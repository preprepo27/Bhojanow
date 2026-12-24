package com.bhojanow.delivery;

import com.bhojanow.common.messaging.Envelope;
import com.bhojanow.common.messaging.MessageHandler;
import com.bhojanow.common.messaging.Outbox;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class Deliveries implements MessageHandler {
  public record Delivery(UUID orderId, String restaurantName, String address, long feePaise, String status,
      boolean foodReady, OffsetDateTime createdAt) {}

  public record Earnings(long todayPaise, long totalPaise, long deliveries) {}

  private static final String SELECT =
      "SELECT order_id, restaurant_name, address, fee_paise, status, food_ready, created_at FROM deliveries ";

  private final JdbcClient jdbc;
  private final Outbox outbox;
  private final long alertSeconds;

  public Deliveries(JdbcClient jdbc, Outbox outbox,
      @Value("${bhojanow.unassigned-alert-seconds}") long alertSeconds) {
    this.jdbc = jdbc;
    this.outbox = outbox;
    this.alertSeconds = alertSeconds;
  }

  @Override
  public void handle(Envelope m) {
    switch (m.type()) {
      case "delivery.assign" -> jdbc.sql("""
              INSERT INTO deliveries (order_id, restaurant_name, address, fee_paise)
              VALUES (:order, :restaurant, :address, :fee)""")
          .param("order", m.orderId()).param("restaurant", m.text("restaurantName"))
          .param("address", m.text("address")).param("fee", m.number("feePaise")).update();
      case "delivery.ready" -> jdbc.sql("UPDATE deliveries SET food_ready = true WHERE order_id = :order")
          .param("order", m.orderId()).update();
      case "delivery.cancel" -> jdbc.sql("""
              UPDATE deliveries SET status = 'CANCELLED' WHERE order_id = :order AND status <> 'DELIVERED'""")
          .param("order", m.orderId()).update();
      default -> throw new IllegalArgumentException("Unexpected message " + m.type());
    }
  }

  public List<Delivery> open() {
    return jdbc.sql(SELECT + "WHERE status = 'OPEN' ORDER BY created_at LIMIT 50").query(Delivery.class).list();
  }

  public List<Delivery> of(UUID partnerId) {
    return jdbc.sql(SELECT + "WHERE partner_id = :partner ORDER BY created_at DESC LIMIT 50")
        .param("partner", partnerId).query(Delivery.class).list();
  }

  public Earnings earnings(UUID partnerId) {
    return jdbc.sql("""
            SELECT CAST(coalesce(sum(fee_paise) FILTER (WHERE (delivered_at AT TIME ZONE 'Asia/Kolkata')::date
                = (now() AT TIME ZONE 'Asia/Kolkata')::date), 0) AS bigint) AS today_paise,
              CAST(coalesce(sum(fee_paise), 0) AS bigint) AS total_paise, count(*) AS deliveries
            FROM deliveries WHERE partner_id = :partner AND status = 'DELIVERED'""")
        .param("partner", partnerId).query(Earnings.class).single();
  }

  /** Two partners may tap at the same moment. The WHERE clause lets only the first one win. */
  @Transactional
  public void accept(UUID orderId, UUID partnerId, String partnerName) {
    int won = jdbc.sql("""
            UPDATE deliveries SET status = 'ASSIGNED', partner_id = :partner
            WHERE order_id = :order AND status = 'OPEN'
              AND NOT EXISTS (SELECT 1 FROM deliveries a
                WHERE a.partner_id = :partner AND a.status IN ('ASSIGNED', 'PICKED_UP'))""")
        .param("partner", partnerId).param("order", orderId).update();
    require(won, "Another partner took this delivery, or you already have one in progress.");
    outbox.add("delivery.assigned", orderId, Map.of("partnerName", partnerName));
  }

  @Transactional
  public void pickUp(UUID orderId, UUID partnerId) {
    int changed = jdbc.sql("""
            UPDATE deliveries SET status = 'PICKED_UP'
            WHERE order_id = :order AND partner_id = :partner AND status = 'ASSIGNED' AND food_ready""")
        .param("order", orderId).param("partner", partnerId).update();
    require(changed, "The food isn't ready yet, or this delivery has changed.");
    outbox.add("delivery.picked-up", orderId, Map.of());
  }

  @Transactional
  public void deliver(UUID orderId, UUID partnerId) {
    int changed = jdbc.sql("""
            UPDATE deliveries SET status = 'DELIVERED', delivered_at = now()
            WHERE order_id = :order AND partner_id = :partner AND status = 'PICKED_UP'""")
        .param("order", orderId).param("partner", partnerId).update();
    require(changed, "Pick up the food before marking it delivered.");
    outbox.add("delivery.delivered", orderId, Map.of());
  }

  /** Tells an admin once. The delivery stays open, so a partner can still take it. */
  @Scheduled(fixedDelay = 10_000)
  @Transactional
  public void alertUnassigned() {
    jdbc.sql("""
            UPDATE deliveries SET alerted = true
            WHERE status = 'OPEN' AND NOT alerted AND created_at < now() - make_interval(secs => :seconds)
            RETURNING order_id""")
        .param("seconds", alertSeconds).query(UUID.class).list()
        .forEach(id -> outbox.add("delivery.unassigned", id, Map.of()));
  }

  private static void require(int changed, String problem) {
    if (changed == 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, problem);
    }
  }
}
