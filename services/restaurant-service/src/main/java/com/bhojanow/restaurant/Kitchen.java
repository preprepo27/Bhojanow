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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

/** Orders as the restaurant sees them. */
@Service
public class Kitchen implements MessageHandler {
  public record Ticket(UUID orderId, String status, String items, long totalPaise, OffsetDateTime createdAt) {}

  private final JdbcClient jdbc;
  private final Outbox outbox;
  private final Catalog catalog;

  public Kitchen(JdbcClient jdbc, Outbox outbox, Catalog catalog) {
    this.jdbc = jdbc;
    this.outbox = outbox;
    this.catalog = catalog;
  }

  @Override
  public void handle(Envelope m) {
    switch (m.type()) {
      case "restaurant.confirm" -> receive(m);
      case "order.rated" -> review(m);
      case "restaurant.cancel" -> jdbc.sql("""
              UPDATE restaurant_orders SET status = 'CANCELLED'
              WHERE order_id = :order AND status IN ('NEW', 'ACCEPTED', 'READY')""")
          .param("order", m.orderId()).update();
      default -> throw new IllegalArgumentException("Unexpected message " + m.type());
    }
  }

  private void receive(Envelope m) {
    jdbc.sql("""
            INSERT INTO restaurant_orders (order_id, restaurant_id, status, items, total_paise)
            VALUES (:order, :restaurant, 'NEW', :items, :total)""")
        .param("order", m.orderId()).param("restaurant", m.uuid("restaurantId"))
        .param("items", m.text("items")).param("total", m.number("itemsPaise")).update();
    // path() instead of required(): messages sent by the previous version have no lines.
    for (var line : m.payload().path("lines")) {
      jdbc.sql("INSERT INTO restaurant_order_lines (order_id, item_id, quantity) VALUES (:order, :item, :quantity)")
          .param("order", m.orderId()).param("item", UUID.fromString(line.required("itemId").asText()))
          .param("quantity", line.required("quantity").asInt()).update();
    }
  }

  /** Keeps a running total, so showing a rating never has to read every review. */
  private void review(Envelope m) {
    jdbc.sql("""
            INSERT INTO reviews (order_id, restaurant_id, stars, comment, customer_name)
            VALUES (:order, :restaurant, :stars, :comment, :name)""")
        .param("order", m.orderId()).param("restaurant", m.uuid("restaurantId")).param("stars", (int) m.number("stars"))
        .param("comment", m.text("comment")).param("name", m.text("customerName")).update();
    jdbc.sql("UPDATE restaurants SET rating_sum = rating_sum + :stars, rating_count = rating_count + 1 WHERE id = :id")
        .param("stars", (int) m.number("stars")).param("id", m.uuid("restaurantId")).update();
    evictAfterCommit(m.uuid("restaurantId"));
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
    jdbc.sql("""
            UPDATE menu_items SET sold = sold + l.quantity
            FROM (SELECT item_id, CAST(sum(quantity) AS int) AS quantity FROM restaurant_order_lines
              WHERE order_id = :order GROUP BY item_id) l
            WHERE id = l.item_id""").param("order", orderId).update();
    evictAfterCommit(jdbc.sql("SELECT restaurant_id FROM restaurant_orders WHERE order_id = :order")
        .param("order", orderId).query(UUID.class).single());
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

  /** Clearing the cache before the commit would let a reader store the old menu again. */
  private void evictAfterCommit(UUID restaurantId) {
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override
      public void afterCommit() {
        catalog.evict(restaurantId);
      }
    });
  }
}
