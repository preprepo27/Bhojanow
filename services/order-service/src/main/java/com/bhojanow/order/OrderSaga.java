package com.bhojanow.order;

import static com.bhojanow.order.OrderStatus.*;

import com.bhojanow.common.messaging.Envelope;
import com.bhojanow.common.messaging.MessageHandler;
import com.bhojanow.common.messaging.Outbox;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Runs the whole order flow: it reacts to each answer, moves the order on and sends the next
 * command. Every method locks the order row first, so two events for one order take turns.
 */
@Service
public class OrderSaga implements MessageHandler {
  private static final Logger log = LoggerFactory.getLogger(OrderSaga.class);

  record Row(UUID id, UUID customerId, UUID restaurantId, String restaurantName, OrderStatus status,
      long itemsPaise, long deliveryFeePaise, String address, Double pickupLat, Double pickupLng, Double dropLat,
      Double dropLng) {}

  /** Positions are null for orders from before maps were added. */
  record Trip(UUID customerId, String restaurantName, String address, long feePaise, Double pickupLat, Double pickupLng,
      Double dropLat, Double dropLng) {}

  record Dish(UUID itemId, int quantity) {}

  private final JdbcClient jdbc;
  private final Outbox outbox;
  private final Offers offers;
  private final long timeoutSeconds;

  public OrderSaga(JdbcClient jdbc, Outbox outbox, Offers offers,
      @Value("${bhojanow.answer-timeout-seconds}") long timeoutSeconds) {
    this.jdbc = jdbc;
    this.outbox = outbox;
    this.offers = offers;
    this.timeoutSeconds = timeoutSeconds;
  }

  @Override
  public void handle(Envelope m) {
    var order = lock(m.orderId());
    if (order == null) {
      throw new IllegalStateException("Unknown order " + m.orderId());
    }
    switch (m.type()) {
      case "payment.succeeded" -> {
        if (order.status() == CANCELLED) {
          refund(order); // The money arrived after we gave up waiting.
        } else {
          move(order, PAID);
          outbox.add("restaurant.confirm", order.id(), Map.of(
              "restaurantId", order.restaurantId(), "items", itemsText(order.id()), "itemsPaise", order.itemsPaise(), "lines", lines(order.id())));
        }
      }
      case "payment.failed" -> {
        if (order.status() != CANCELLED) {
          cancel(order, "Payment was declined");
        }
      }
      case "payment.refunded" ->
          jdbc.sql("UPDATE orders SET refund_status = 'DONE' WHERE id = :id").param("id", order.id()).update();
      case "restaurant.accepted" -> {
        if (move(order, ACCEPTED)) {
          outbox.add("delivery.assign", order.id(), new Trip(order.customerId(), order.restaurantName(), order.address(),
              order.deliveryFeePaise(), order.pickupLat(), order.pickupLng(), order.dropLat(), order.dropLng()));
        }
      }
      case "restaurant.rejected" -> {
        if (order.status() != CANCELLED) {
          cancel(order, "The restaurant couldn't take this order");
        }
      }
      case "restaurant.ready" -> {
        if (move(order, READY)) {
          outbox.add("delivery.ready", order.id(), Map.of());
        }
      }
      case "delivery.assigned" ->
          jdbc.sql("UPDATE orders SET partner_name = :partner, needs_attention = false WHERE id = :id")
              .param("partner", m.text("partnerName")).param("id", order.id()).update();
      case "delivery.unassigned" -> jdbc.sql("""
              UPDATE orders SET needs_attention = true
              WHERE id = :id AND partner_name IS NULL AND status IN ('ACCEPTED', 'READY')""")
          .param("id", order.id()).update();
      case "delivery.picked-up" -> move(order, PICKED_UP);
      case "delivery.delivered" -> move(order, DELIVERED);
      default -> throw new IllegalArgumentException("Unexpected message " + m.type());
    }
  }

  /** Customers may cancel only until the restaurant accepts. */
  @Transactional
  public void cancelByCustomer(UUID orderId, UUID customerId) {
    var order = lock(orderId);
    if (order == null || !order.customerId().equals(customerId)) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found.");
    }
    if (order.status() != CREATED && order.status() != PAID) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "The restaurant has started on this order, so it can't be cancelled.");
    }
    cancel(order, "Cancelled by the customer");
  }

  @Transactional
  public void cancelByAdmin(UUID orderId) {
    var order = lock(orderId);
    if (order == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found.");
    }
    if (!order.status().canMoveTo(CANCELLED)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "This order can no longer be cancelled.");
    }
    cancel(order, "Cancelled by support");
  }

  /** Gives up on orders whose payment or restaurant never answered. */
  @Scheduled(fixedDelay = 5_000)
  @Transactional
  public void expire() {
    List<UUID> late = jdbc.sql("""
            SELECT id FROM orders WHERE deadline_at < now()
            ORDER BY deadline_at LIMIT 50 FOR UPDATE SKIP LOCKED""").query(UUID.class).list();
    for (var id : late) {
      var order = lock(id);
      cancel(order, order.status() == CREATED ? "Payment took too long" : "The restaurant didn't respond");
    }
  }

  private void cancel(Row order, String reason) {
    jdbc.sql("UPDATE orders SET cancel_reason = :reason, needs_attention = false WHERE id = :id")
        .param("reason", reason).param("id", order.id()).update();
    move(order, CANCELLED);
    offers.giveBack(order.id());
    if (order.status().refundable()) {
      refund(order);
      outbox.add("restaurant.cancel", order.id(), Map.of());
    }
    if (order.status() == ACCEPTED || order.status() == READY) {
      outbox.add("delivery.cancel", order.id(), Map.of());
    }
  }

  private void refund(Row order) {
    jdbc.sql("UPDATE orders SET refund_status = 'PENDING' WHERE id = :id").param("id", order.id()).update();
    outbox.add("payment.refund", order.id(), Map.of());
  }

  /**
   * Returns false if the order was cancelled meanwhile, because a late answer is then harmless.
   * Any other illegal move is a bug or an out-of-order message, so it fails and is retried.
   */
  private boolean move(Row order, OrderStatus next) {
    if (order.status() == CANCELLED) {
      log.info("Order {} is cancelled; ignoring the move to {}", order.id(), next);
      return false;
    }
    if (!order.status().canMoveTo(next)) {
      throw new IllegalStateException("Order " + order.id() + " can't move from " + order.status() + " to " + next);
    }
    // Only a paid order waits on a deadline again, this time for the restaurant.
    jdbc.sql("""
            UPDATE orders SET status = :status,
              deadline_at = CASE WHEN :waits THEN now() + make_interval(secs => :timeout) END
            WHERE id = :id""")
        .param("status", next.name()).param("waits", next == PAID).param("timeout", timeoutSeconds)
        .param("id", order.id()).update();
    jdbc.sql("INSERT INTO order_status_history (order_id, status) VALUES (:id, :status)")
        .param("id", order.id()).param("status", next.name()).update();
    outbox.add("order.status-changed", order.id(), Map.of("customerId", order.customerId(),
        "restaurantName", order.restaurantName(), "status", next.name()));
    return true;
  }

  private Row lock(UUID id) {
    return jdbc.sql("""
            SELECT id, customer_id, restaurant_id, restaurant_name, status, items_paise, delivery_fee_paise, address,
              pickup_lat, pickup_lng, drop_lat, drop_lng
            FROM orders WHERE id = :id FOR UPDATE""")
        .param("id", id).query(Row.class).optional().orElse(null);
  }

  private List<Dish> lines(UUID orderId) {
    return jdbc.sql("SELECT item_id, quantity FROM order_items WHERE order_id = :id AND item_id IS NOT NULL ORDER BY line")
        .param("id", orderId).query(Dish.class).list();
  }

  private String itemsText(UUID orderId) {
    return jdbc.sql("""
            SELECT string_agg(quantity || ' x ' || name, ', ' ORDER BY line) FROM order_items WHERE order_id = :id""")
        .param("id", orderId).query(String.class).single();
  }
}
