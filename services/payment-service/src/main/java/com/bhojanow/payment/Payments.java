package com.bhojanow.payment;

import com.bhojanow.common.messaging.Envelope;
import com.bhojanow.common.messaging.MessageHandler;
import com.bhojanow.common.messaging.Outbox;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Simulated payments with a real ledger. No money moves. */
@Service
public class Payments implements MessageHandler {
  public record Entry(long id, UUID orderId, String account, long amountPaise, OffsetDateTime createdAt) {}

  public record Totals(long collectedPaise, long refundedPaise, long ledgerSumPaise) {}

  private final JdbcClient jdbc;
  private final Outbox outbox;

  public Payments(JdbcClient jdbc, Outbox outbox) {
    this.jdbc = jdbc;
    this.outbox = outbox;
  }

  @Override
  public void handle(Envelope m) {
    switch (m.type()) {
      case "payment.charge" -> charge(m);
      case "payment.refund" -> refund(m.orderId());
      default -> throw new IllegalArgumentException("Unexpected message " + m.type());
    }
  }

  private void charge(Envelope m) {
    boolean ok = !m.text("method").equals("TEST_DECLINE");
    long amount = m.number("amountPaise");
    jdbc.sql("""
            INSERT INTO payments (order_id, customer_id, amount_paise, method, status)
            VALUES (:order, :customer, :amount, :method, :status)""")
        .param("order", m.orderId()).param("customer", m.uuid("customerId")).param("amount", amount)
        .param("method", m.text("method")).param("status", ok ? "SUCCEEDED" : "FAILED").update();
    if (ok) {
      record(m.orderId(), amount);
    }
    outbox.add(ok ? "payment.succeeded" : "payment.failed", m.orderId(), Map.of());
  }

  private void refund(UUID orderId) {
    int changed = jdbc.sql("UPDATE payments SET status = 'REFUNDED' WHERE order_id = :order AND status = 'SUCCEEDED'")
        .param("order", orderId).update();
    if (changed == 0) {
      throw new IllegalStateException("Nothing to refund for order " + orderId);
    }
    long amount = jdbc.sql("SELECT amount_paise FROM payments WHERE order_id = :order")
        .param("order", orderId).query(Long.class).single();
    record(orderId, -amount);
    outbox.add("payment.refunded", orderId, Map.of());
  }

  /** Moves the amount from the customer to the platform. A refund is the same with a minus sign. */
  private void record(UUID orderId, long amount) {
    jdbc.sql("""
            INSERT INTO ledger_entries (order_id, account, amount_paise)
            VALUES (:order, 'CUSTOMER', :out), (:order, 'PLATFORM', :in)""")
        .param("order", orderId).param("out", -amount).param("in", amount).update();
  }

  public List<Entry> ledger() {
    return jdbc.sql("SELECT id, order_id, account, amount_paise, created_at FROM ledger_entries ORDER BY id DESC LIMIT 100")
        .query(Entry.class).list();
  }

  public Totals totals() {
    return jdbc.sql("""
            SELECT CAST(coalesce(sum(amount_paise) FILTER (WHERE account = 'PLATFORM' AND amount_paise > 0), 0) AS bigint) AS collected_paise,
              CAST(coalesce(-sum(amount_paise) FILTER (WHERE account = 'PLATFORM' AND amount_paise < 0), 0) AS bigint) AS refunded_paise,
              CAST(coalesce(sum(amount_paise), 0) AS bigint) AS ledger_sum_paise
            FROM ledger_entries""").query(Totals.class).single();
  }
}
