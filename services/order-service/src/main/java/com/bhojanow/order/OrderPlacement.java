package com.bhojanow.order;

import com.bhojanow.common.messaging.Outbox;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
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

  public record Request(UUID restaurantId, String address, String paymentMethod, List<Pick> items) {}

  record Existing(UUID id, String requestHash) {}

  static final long DELIVERY_FEE_PAISE = 3_000;

  private final JdbcClient jdbc;
  private final TransactionTemplate transaction;
  private final MenuClient menus;
  private final Outbox outbox;
  private final long timeoutSeconds;

  public OrderPlacement(JdbcClient jdbc, TransactionTemplate transaction, MenuClient menus, Outbox outbox,
      @Value("${bhojanow.answer-timeout-seconds}") long timeoutSeconds) {
    this.jdbc = jdbc;
    this.transaction = transaction;
    this.menus = menus;
    this.outbox = outbox;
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
      lines.add(new Orders.Line(item.name(), item.pricePaise(), pick.quantity()));
    }
    return lines;
  }

  private UUID save(UUID customerId, String key, String hash, Request request, MenuClient.Restaurant restaurant,
      List<Orders.Line> lines) {
    var id = UUID.randomUUID();
    long items = lines.stream().mapToLong(l -> l.pricePaise() * l.quantity()).sum();
    long total = items + DELIVERY_FEE_PAISE;
    int added = jdbc.sql("""
            INSERT INTO orders (id, customer_id, restaurant_id, restaurant_name, status, payment_method, address,
              items_paise, delivery_fee_paise, total_paise, idempotency_key, request_hash, deadline_at)
            VALUES (:id, :customer, :restaurant, :restaurantName, 'CREATED', :method, :address,
              :items, :fee, :total, :key, :hash, now() + make_interval(secs => :timeout))
            ON CONFLICT (customer_id, idempotency_key) DO NOTHING""")
        .param("id", id).param("customer", customerId).param("restaurant", restaurant.id())
        .param("restaurantName", restaurant.name()).param("method", request.paymentMethod())
        .param("address", request.address()).param("items", items).param("fee", DELIVERY_FEE_PAISE)
        .param("total", total).param("key", key).param("hash", hash).param("timeout", timeoutSeconds)
        .update();
    if (added == 0) {
      // Another tap got here first and has committed by now.
      return earlier(customerId, key, hash).orElseThrow();
    }
    for (int i = 0; i < lines.size(); i++) {
      var line = lines.get(i);
      jdbc.sql("""
              INSERT INTO order_items (order_id, line, name, price_paise, quantity)
              VALUES (:order, :line, :name, :price, :quantity)""")
          .param("order", id).param("line", i + 1).param("name", line.name())
          .param("price", line.pricePaise()).param("quantity", line.quantity()).update();
    }
    jdbc.sql("INSERT INTO order_status_history (order_id, status) VALUES (:order, 'CREATED')")
        .param("order", id).update();
    outbox.add("payment.charge", id,
        Map.of("customerId", customerId, "amountPaise", total, "method", request.paymentMethod()));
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
