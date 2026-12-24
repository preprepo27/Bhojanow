package com.bhojanow.restaurant;

import com.bhojanow.common.messaging.Envelope;
import com.bhojanow.common.messaging.MessageHandler;
import com.bhojanow.common.messaging.Outbox;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Orders as the restaurant sees them. */
@Service
public class Kitchen implements MessageHandler {
  public record Ticket(UUID orderId, String status, String items, long totalPaise, OffsetDateTime createdAt) {}

  private final JdbcClient jdbc;
  private final Outbox outbox;

  public Kitchen(JdbcClient jdbc, Outbox outbox) {
    this.jdbc = jdbc;
    this.outbox = outbox;
  }

  @Override
  public void handle(Envelope m) {
    switch (m.type()) {
      case "restaurant.confirm" -> jdbc.sql("""
              INSERT INTO restaurant_orders (order_id, restaurant_id, status, items, total_paise)
              VALUES (:order, :restaurant, 'NEW', :items, :total)""")
          .param("order", m.orderId()).param("restaurant", m.uuid("restaurantId"))
          .param("items", m.text("items")).param("total", m.number("itemsPaise")).update();
      case "restaurant.cancel" -> jdbc.sql("""
              UPDATE restaurant_orders SET status = 'CANCELLED'
              WHERE order_id = :order AND status IN ('NEW', 'ACCEPTED', 'READY')""")
          .param("order", m.orderId()).update();
      default -> throw new IllegalArgumentException("Unexpected message " + m.type());
    }
  }

  public List<Ticket> tickets(UUID ownerId) {
    return jdbc.sql("""
            SELECT o.order_id, o.status, o.items, o.total_paise, o.created_at
            FROM restaurant_orders o JOIN restaurants r ON r.id = o.restaurant_id
            WHERE r.owner_id = :owner ORDER BY o.created_at DESC LIMIT 100""")
        .param("owner", ownerId).query(Ticket.class).list();
  }

  @Transactional
  public void accept(UUID ownerId, UUID orderId) {
    move(ownerId, orderId, "NEW", "ACCEPTED", "restaurant.accepted");
  }

  @Transactional
  public void reject(UUID ownerId, UUID orderId) {
    move(ownerId, orderId, "NEW", "REJECTED", "restaurant.rejected");
  }

  @Transactional
  public void ready(UUID ownerId, UUID orderId) {
    move(ownerId, orderId, "ACCEPTED", "READY", "restaurant.ready");
  }

  /** The WHERE clause does the check, so two clicks or two screens can't both succeed. */
  private void move(UUID ownerId, UUID orderId, String from, String to, String event) {
    int changed = jdbc.sql("""
            UPDATE restaurant_orders SET status = :to
            WHERE order_id = :order AND status = :from
              AND restaurant_id = (SELECT id FROM restaurants WHERE owner_id = :owner)""")
        .param("to", to).param("order", orderId).param("from", from).param("owner", ownerId).update();
    if (changed == 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "This order has already moved on. Refresh to see its status.");
    }
    outbox.add(event, orderId, Map.of());
  }
}
