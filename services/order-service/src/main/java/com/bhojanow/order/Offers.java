package com.bhojanow.order;

import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** Discount codes. Each customer can use a code once; a cancelled order gives it back. */
@Component
public class Offers {
  public record Offer(String code, int percent, long maxDiscountPaise, long minItemsPaise, boolean firstOrderOnly,
      boolean active) {}

  /** Either a discount, or a sentence that says why there is none. */
  public record Result(long discountPaise, String problem) {}

  private static final String SELECT =
      "SELECT code, percent, max_discount_paise, min_items_paise, first_order_only, active FROM offers ";

  private final JdbcClient jdbc;

  public Offers(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  public List<Offer> active() {
    return jdbc.sql(SELECT + "WHERE active ORDER BY percent DESC, code").query(Offer.class).list();
  }

  public List<Offer> all() {
    return jdbc.sql(SELECT + "ORDER BY active DESC, code").query(Offer.class).list();
  }

  public void save(Offer o) {
    jdbc.sql("""
            INSERT INTO offers (code, percent, max_discount_paise, min_items_paise, first_order_only, active)
            VALUES (:code, :percent, :max, :min, :first, :active)
            ON CONFLICT (code) DO UPDATE SET percent = excluded.percent, max_discount_paise = excluded.max_discount_paise,
              min_items_paise = excluded.min_items_paise, first_order_only = excluded.first_order_only, active = excluded.active""")
        .param("code", o.code()).param("percent", o.percent()).param("max", o.maxDiscountPaise())
        .param("min", o.minItemsPaise()).param("first", o.firstOrderOnly()).param("active", o.active()).update();
  }

  public Result check(UUID customerId, String code, long itemsPaise) {
    var found = jdbc.sql(SELECT + "WHERE code = :code AND active").param("code", normal(code)).query(Offer.class).optional();
    if (found.isEmpty()) {
      return new Result(0, "This code isn't valid.");
    }
    var offer = found.get();
    if (itemsPaise < offer.minItemsPaise()) {
      return new Result(0, "Add food worth ₹" + rupees(offer.minItemsPaise() - itemsPaise) + " more to use " + offer.code() + ".");
    }
    if (exists("SELECT 1 FROM offer_uses WHERE customer_id = :customer AND code = :code", customerId, offer.code())) {
      return new Result(0, "You have already used " + offer.code() + ".");
    }
    if (offer.firstOrderOnly() && jdbc.sql("""
            SELECT count(*) FROM orders WHERE customer_id = :customer AND status <> 'CANCELLED'""")
        .param("customer", customerId).query(Long.class).single() > 0) {
      return new Result(0, offer.code() + " is only for your first order.");
    }
    return new Result(discount(offer, itemsPaise), null);
  }

  static long discount(Offer offer, long itemsPaise) {
    // Whole rupees, rounded down, so the bill stays easy to read.
    long part = itemsPaise * offer.percent() / 100 / 100 * 100;
    return Math.min(part, offer.maxDiscountPaise());
  }

  /** Runs in the order's transaction. The primary key settles two orders placed at once. */
  void redeem(String code, UUID customerId, UUID orderId) {
    int added = jdbc.sql("""
            INSERT INTO offer_uses (code, customer_id, order_id) VALUES (:code, :customer, :order)
            ON CONFLICT (code, customer_id) DO NOTHING""")
        .param("code", code).param("customer", customerId).param("order", orderId).update();
    if (added == 0) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "You have already used " + code + ".");
    }
  }

  void giveBack(UUID orderId) {
    jdbc.sql("DELETE FROM offer_uses WHERE order_id = :order").param("order", orderId).update();
  }

  static String normal(String code) {
    return code.trim().toUpperCase(Locale.ROOT);
  }

  private static String rupees(long paise) {
    return paise % 100 == 0 ? String.valueOf(paise / 100) : String.format(Locale.ROOT, "%.2f", paise / 100.0);
  }

  private boolean exists(String sql, UUID customerId, String code) {
    return !jdbc.sql(sql).param("customer", customerId).param("code", code).query(Integer.class).list().isEmpty();
  }
}
