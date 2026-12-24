package com.bhojanow.order;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Reads for the order screens. */
@Repository
public class Orders {
  public record Summary(UUID id, UUID customerId, UUID restaurantId, String restaurantName, OrderStatus status,
      String refundStatus, long itemsPaise, long discountPaise, String offerCode, long deliveryFeePaise, long totalPaise, String address, String partnerName,
      String cancelReason, boolean needsAttention, int etaMinutes, Integer stars,
      OffsetDateTime createdAt) {}

  public record Line(UUID itemId, String name, long pricePaise, int quantity) {}

  public record Step(OrderStatus status, OffsetDateTime at) {}

  public record Detail(Summary order, List<Line> items, List<Step> history) {}

  public record Count(OrderStatus status, long total) {}

  private static final String SELECT = """
      SELECT id, customer_id, restaurant_id, restaurant_name, status, refund_status, items_paise, discount_paise, offer_code,
        delivery_fee_paise, total_paise, address, partner_name, cancel_reason, needs_attention, eta_minutes,
        (SELECT stars FROM order_ratings r WHERE r.order_id = orders.id) AS stars, created_at
      FROM orders\s""";

  private final JdbcClient jdbc;

  public Orders(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  public List<Summary> of(UUID customerId) {
    return jdbc.sql(SELECT + "WHERE customer_id = :customer ORDER BY created_at DESC LIMIT 50")
        .param("customer", customerId).query(Summary.class).list();
  }

  public List<Summary> latest() {
    return jdbc.sql(SELECT + "ORDER BY needs_attention DESC, created_at DESC LIMIT 100").query(Summary.class).list();
  }

  public List<Count> counts() {
    return jdbc.sql("SELECT status, count(*) AS total FROM orders GROUP BY status").query(Count.class).list();
  }

  public Optional<Detail> detail(UUID id) {
    return jdbc.sql(SELECT + "WHERE id = :id").param("id", id).query(Summary.class).optional()
        .map(order -> new Detail(order,
            jdbc.sql("SELECT item_id, name, price_paise, quantity FROM order_items WHERE order_id = :id ORDER BY line")
                .param("id", id).query(Line.class).list(),
            jdbc.sql("SELECT status, at FROM order_status_history WHERE order_id = :id ORDER BY id")
                .param("id", id).query(Step.class).list()));
  }
}
