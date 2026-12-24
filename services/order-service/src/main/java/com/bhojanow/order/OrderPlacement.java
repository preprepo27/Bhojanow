package com.bhojanow.order;

import com.bhojanow.common.messaging.Outbox;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.DigestUtils;
import org.springframework.web.server.ResponseStatusException;

/** Creates an order once, however many times the customer taps the button. */
@Service
public class OrderPlacement {
  public record Pick(UUID itemId, int quantity) {}

  public record Request(UUID restaurantId, String address, Distance.Point drop, String paymentMethod, String offerCode,
      List<Pick> items) {}

  /** What the customer will pay. offerProblem says why a code gave no discount. */
  public record Bill(long itemsPaise, long discountPaise, long deliveryFeePaise, long totalPaise, String offerCode,
      String offerProblem, int etaMinutes, Double distanceKm) {}

  record Existing(UUID id, String requestHash) {}

  /** Used when the restaurant or the customer has no position yet. */
  private static final int USUAL_TRAVEL_MINUTES = 15;

  private final JdbcClient jdbc;
  private final TransactionTemplate transaction;
  private final MenuClient menus;
  private final Outbox outbox;
  private final Offers offers;
  private final long timeoutSeconds;

  public OrderPlacement(JdbcClient jdbc, TransactionTemplate transaction, MenuClient menus, Outbox outbox,
      Offers offers,
      @Value("${bhojanow.answer-timeout-seconds}") long timeoutSeconds) {
    this.jdbc = jdbc;
    this.transaction = transaction;
    this.menus = menus;
    this.outbox = outbox;
    this.offers = offers;
    this.timeoutSeconds = timeoutSeconds;
  }

  public UUID place(UUID customerId, String key, Request request) {
    // A checksum to compare two requests, not a security measure.
    var hash = DigestUtils.md5DigestAsHex(request.toString().getBytes(StandardCharsets.UTF_8));
    var earlier = earlier(customerId, key, hash);
    if (earlier.isPresent()) {
      return earlier.get();
    }
    // The HTTP call stays outside the transaction, so a slow restaurant service can't hold a connection.
    var menu = menus.menu(request.restaurantId());
    var lines = price(menu, request.items());
    return transaction.execute(status -> save(customerId, key, hash, request, menu.restaurant(), lines));
  }

  /** The same sums as a real order, so the checkout page never has to guess. */
  public Bill quote(UUID customerId, UUID restaurantId, Distance.Point drop, List<Pick> items, String offerCode) {
    var menu = menus.menu(restaurantId);
    return bill(customerId, price(menu, items), offerCode, menu.restaurant(), drop);
  }

  private Bill bill(UUID customerId, List<Orders.Line> lines, String offerCode, MenuClient.Restaurant restaurant,
      Distance.Point drop) {
    Double km = null;
    long fee = Distance.feePaise(0);
    int eta = restaurant.prepMinutes() + USUAL_TRAVEL_MINUTES;
    if (restaurant.lat() != null && drop != null) {
      km = Distance.roadKm(new Distance.Point(restaurant.lat(), restaurant.lng()), drop);
      if (km > Distance.MAX_KM) {
        throw new ResponseStatusException(HttpStatus.CONFLICT, String.format(Locale.ROOT,
            "%s is about %.0f km from this address and delivers up to %.0f km.", restaurant.name(), km, Distance.MAX_KM));
      }
      fee = Distance.feePaise(km);
      eta = restaurant.prepMinutes() + Distance.travelMinutes(km);
    }
    long items = lines.stream().mapToLong(l -> l.pricePaise() * l.quantity()).sum();
    if (offerCode == null || offerCode.isBlank()) {
      return new Bill(items, 0, fee, items + fee, null, null, eta, km);
    }
    var offer = offers.check(customerId, offerCode, items);
    return new Bill(items, offer.discountPaise(), fee, items - offer.discountPaise() + fee,
        Offers.normal(offerCode), offer.problem(), eta, km);
  }

  /** Prices come from the menu. The browser is never trusted to send them. */
  static List<Orders.Line> price(MenuClient.Menu menu, List<Pick> picks) {
    if (!menu.restaurant().open()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, menu.restaurant().name() + " is closed right now.");
    }
    var byId = menu.items().stream().collect(Collectors.toMap(MenuClient.MenuItem::id, Function.identity()));
    List<Orders.Line> lines = new ArrayList<>();
    for (var pick : picks) {
      var item = byId.get(pick.itemId());
      if (item == null || !item.available()) {
        throw new ResponseStatusException(HttpStatus.CONFLICT,
            (item == null ? "An item in your cart" : item.name()) + " is no longer available.");
      }
      lines.add(new Orders.Line(item.id(), item.name(), item.pricePaise(), pick.quantity()));
    }
    return lines;
  }

  private UUID save(UUID customerId, String key, String hash, Request request, MenuClient.Restaurant restaurant,
      List<Orders.Line> lines) {
    var id = UUID.randomUUID();
    // One customer's orders take turns. Without this, a second tap could arrive just after the first
    // was saved and be told that its own offer is already used.
    jdbc.sql("SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(:customer, 0))")
        .param("customer", customerId.toString()).query(Integer.class).single();
    var repeat = earlier(customerId, key, hash);
    if (repeat.isPresent()) {
      return repeat.get();
    }
    var bill = bill(customerId, lines, request.offerCode(), restaurant, request.drop());
    if (bill.offerProblem() != null) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, bill.offerProblem());
    }
    int added = jdbc.sql("""
            INSERT INTO orders (id, customer_id, restaurant_id, restaurant_name, status, payment_method, address,
              items_paise, discount_paise, offer_code, delivery_fee_paise, total_paise, eta_minutes, idempotency_key,
              request_hash, pickup_lat, pickup_lng, drop_lat, drop_lng, deadline_at)
            VALUES (:id, :customer, :restaurant, :restaurantName, 'CREATED', :method, :address,
              :items, :discount, :offer, :fee, :total, :eta, :key, :hash,
              :pickupLat, :pickupLng, :dropLat, :dropLng, now() + make_interval(secs => :timeout))
            ON CONFLICT (customer_id, idempotency_key) DO NOTHING""")
        .param("id", id).param("customer", customerId).param("restaurant", restaurant.id())
        .param("restaurantName", restaurant.name()).param("method", request.paymentMethod())
        .param("address", request.address()).param("items", bill.itemsPaise()).param("discount", bill.discountPaise())
        .param("offer", bill.offerCode()).param("fee", bill.deliveryFeePaise()).param("eta", bill.etaMinutes())
        .param("total", bill.totalPaise()).param("pickupLat", restaurant.lat()).param("pickupLng", restaurant.lng())
        .param("dropLat", request.drop().lat()).param("dropLng", request.drop().lng()).param("key", key).param("hash", hash).param("timeout", timeoutSeconds)
        .update();
    if (added == 0) {
      // The lock should prevent this. The unique key is the guarantee.
      return earlier(customerId, key, hash).orElseThrow();
    }
    for (int i = 0; i < lines.size(); i++) {
      var line = lines.get(i);
      jdbc.sql("""
              INSERT INTO order_items (order_id, line, item_id, name, price_paise, quantity)
              VALUES (:order, :line, :item, :name, :price, :quantity)""")
          .param("order", id).param("line", i + 1).param("item", line.itemId()).param("name", line.name())
          .param("price", line.pricePaise()).param("quantity", line.quantity()).update();
    }
    if (bill.offerCode() != null) {
      offers.redeem(bill.offerCode(), customerId, id);
    }
    jdbc.sql("INSERT INTO order_status_history (order_id, status) VALUES (:order, 'CREATED')")
        .param("order", id).update();
    outbox.add("payment.charge", id,
        Map.of("customerId", customerId, "amountPaise", bill.totalPaise(), "method", request.paymentMethod()));
    return id;
  }

  private Optional<UUID> earlier(UUID customerId, String key, String hash) {
    return jdbc.sql("SELECT id, request_hash FROM orders WHERE customer_id = :customer AND idempotency_key = :key")
        .param("customer", customerId).param("key", key).query(Existing.class).optional()
        .map(e -> {
          if (!e.requestHash().equals(hash)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This request key was already used for a different order.");
          }
          return e.id();
        });
  }
}
