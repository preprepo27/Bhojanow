package com.bhojanow.order;

import com.bhojanow.common.messaging.Outbox;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Only a customer who received the food can rate it, and only once. */
@Service
public class OrderRatings {
  private final JdbcClient jdbc;
  private final Outbox outbox;

  public OrderRatings(JdbcClient jdbc, Outbox outbox) {
    this.jdbc = jdbc;
    this.outbox = outbox;
  }

  @Transactional
  public void rate(UUID orderId, UUID customerId, String name, int stars, String comment) {
    var restaurantId = jdbc.sql("""
            SELECT restaurant_id FROM orders WHERE id = :order AND customer_id = :customer AND status = 'DELIVERED'""")
        .param("order", orderId).param("customer", customerId).query(UUID.class).optional()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "You can rate an order once it's delivered."));
    int added = jdbc.sql("INSERT INTO order_ratings (order_id, stars) VALUES (:order, :stars) ON CONFLICT DO NOTHING")
        .param("order", orderId).param("stars", stars).update();
    if (added == 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "You have already rated this order.");
    }
    // Reviews are public, so only the first name is shown.
    outbox.add("order.rated", orderId, Map.of("restaurantId", restaurantId, "stars", stars,
        "comment", comment.trim(), "customerName", name.trim().split("\\s+")[0]));
  }
}
