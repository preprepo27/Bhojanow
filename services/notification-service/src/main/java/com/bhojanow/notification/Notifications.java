package com.bhojanow.notification;

import com.bhojanow.common.messaging.Envelope;
import com.bhojanow.common.messaging.MessageHandler;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** In-app messages. Email would be added here as a second channel. */
@Service
public class Notifications implements MessageHandler {
  public record Item(long id, UUID orderId, String message, boolean seen, OffsetDateTime createdAt) {}

  private final JdbcClient jdbc;

  public Notifications(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  @Override
  public void handle(Envelope m) {
    switch (m.type()) {
      case "order.status-changed" ->
          save(m.uuid("customerId"), m.orderId(), words(m.text("status"), m.text("restaurantName")));
      case "delivery.unassigned" -> save(null, m.orderId(), "No delivery partner has taken this order yet.");
      default -> throw new IllegalArgumentException("Unexpected message " + m.type());
    }
  }

  private static String words(String status, String restaurant) {
    return switch (status) {
      case "PAID" -> "Payment received. Waiting for " + restaurant + " to accept.";
      case "ACCEPTED" -> restaurant + " is preparing your food.";
      case "READY" -> "Your food from " + restaurant + " is ready for pickup.";
      case "PICKED_UP" -> "Your food from " + restaurant + " is on its way.";
      case "DELIVERED" -> "Delivered. Enjoy your meal from " + restaurant + "!";
      case "CANCELLED" -> "Your order from " + restaurant + " was cancelled. Any payment will be refunded.";
      default -> "Your order from " + restaurant + " was updated.";
    };
  }

  private void save(UUID userId, UUID orderId, String message) {
    jdbc.sql("INSERT INTO notifications (user_id, order_id, message) VALUES (:user, :order, :message)")
        .param("user", userId).param("order", orderId).param("message", message).update();
  }

  public List<Item> of(UUID userId, boolean admin) {
    return jdbc.sql("""
            SELECT id, order_id, message, seen, created_at FROM notifications
            WHERE user_id = :user OR (:admin AND user_id IS NULL) ORDER BY id DESC LIMIT 30""")
        .param("user", userId).param("admin", admin).query(Item.class).list();
  }

  public void markSeen(UUID userId, boolean admin) {
    jdbc.sql("""
            UPDATE notifications SET seen = true
            WHERE NOT seen AND (user_id = :user OR (:admin AND user_id IS NULL))""")
        .param("user", userId).param("admin", admin).update();
  }
}
