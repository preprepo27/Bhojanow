package com.bhojanow.restaurant;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Reads restaurants and menus. Customer pages go through Redis; order pricing never does. */
@Component
public class Catalog {
  public record Restaurant(UUID id, String name, String cuisine, String area, boolean open, boolean approved,
      int prepMinutes, int etaMinutes, double rating, int ratingCount, long fromPaise, boolean pureVeg,
      UUID photoId, Double lat, Double lng) {}

  public record MenuItem(UUID id, String name, String description, String category, long pricePaise, boolean veg,
      boolean available, int sold, UUID photoId) {}

  /** A dish with the restaurant that makes it. */
  public record Dish(UUID id, String name, long pricePaise, boolean veg, int sold, UUID restaurantId,
      String restaurantName, UUID photoId) {}

  public record Category(String name, UUID photoId) {}

  public record Review(int stars, String comment, String customerName, OffsetDateTime createdAt) {}

  public record Menu(Restaurant restaurant, List<MenuItem> items) {}

  private static final Logger log = LoggerFactory.getLogger(Catalog.class);
  /** Travel is a flat allowance until deliveries are tracked on a map. */
  static final String RESTAURANTS = """
      SELECT id, name, cuisine, area, open, approved, prep_minutes, prep_minutes + 15 AS eta_minutes,
        CAST(CASE WHEN rating_count = 0 THEN 0 ELSE round(CAST(rating_sum AS numeric) / rating_count, 1) END
          AS double precision) AS rating, rating_count,
        coalesce((SELECT min(price_paise) FROM menu_items m WHERE m.restaurant_id = r.id AND m.available), 0) AS from_paise,
        (SELECT count(*) > 0 AND bool_and(veg) FROM menu_items m WHERE m.restaurant_id = r.id) AS pure_veg,
        coalesce(photo_id, (SELECT photo_id FROM menu_items m WHERE m.restaurant_id = r.id AND m.photo_id IS NOT NULL
          ORDER BY sold DESC, price_paise DESC LIMIT 1)) AS photo_id, lat, lng
      FROM restaurants r\s""";
  private static final Duration TTL = Duration.ofSeconds(60);

  private final JdbcClient jdbc;
  private final StringRedisTemplate redis;
  private final ObjectMapper json;

  public Catalog(JdbcClient jdbc, StringRedisTemplate redis, ObjectMapper json) {
    this.jdbc = jdbc;
    this.redis = redis;
    this.json = json;
  }

  public List<Restaurant> search(String text) {
    // Escape LIKE wildcards so a search for "50%" means exactly that.
    var like = "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    return jdbc.sql(RESTAURANTS + """
            WHERE approved AND (name ILIKE :like OR cuisine ILIKE :like OR area ILIKE :like
              OR EXISTS (SELECT 1 FROM menu_items m WHERE m.restaurant_id = r.id AND (m.name ILIKE :like OR m.category ILIKE :like)))
            ORDER BY open DESC, name LIMIT 60""")
        .param("like", like).query(Restaurant.class).list();
  }

  public Optional<Menu> cachedMenu(UUID id) {
    try {
      var hit = redis.opsForValue().get(key(id));
      if (hit != null) {
        return Optional.of(json.readValue(hit, Menu.class));
      }
    } catch (JsonProcessingException | RuntimeException e) {
      log.warn("Menu cache read failed, using the database: {}", e.getMessage());
    }
    var menu = menu(id);
    menu.ifPresent(m -> {
      try {
        redis.opsForValue().set(key(id), json.writeValueAsString(m), TTL);
      } catch (JsonProcessingException | RuntimeException e) {
        log.warn("Menu cache write failed: {}", e.getMessage());
      }
    });
    return menu;
  }

  public Optional<Menu> menu(UUID id) {
    return jdbc.sql(RESTAURANTS + "WHERE id = :id")
        .param("id", id).query(Restaurant.class).optional()
        .map(r -> new Menu(r, jdbc.sql("""
                SELECT id, name, description, category, price_paise, veg, available, sold, photo_id FROM menu_items
                WHERE restaurant_id = :id ORDER BY category, name""")
            .param("id", id).query(MenuItem.class).list()));
  }

  /** The best-selling dishes from different restaurants, at most two from each. */
  public List<Dish> dishesToTry() {
    return jdbc.sql("""
            SELECT id, name, price_paise, veg, sold, restaurant_id, restaurant_name, photo_id FROM (
              SELECT m.id, m.name, m.price_paise, m.veg, m.sold, m.photo_id, r.id AS restaurant_id, r.name AS restaurant_name,
                row_number() OVER (PARTITION BY r.id ORDER BY m.sold DESC, m.photo_id IS NULL, m.price_paise DESC) AS place
              FROM menu_items m JOIN restaurants r ON r.id = m.restaurant_id
              WHERE r.approved AND r.open AND m.available) ranked
            WHERE place <= 2 ORDER BY place, sold DESC, name LIMIT 12""").query(Dish.class).list();
  }

  /** Menu sections people can browse by, each with the photo of its most sold dish. */
  public List<Category> categories() {
    return jdbc.sql("""
            SELECT name, photo_id FROM (
              SELECT DISTINCT ON (m.category) m.category AS name, m.photo_id, count(*) OVER (PARTITION BY m.category) AS dishes
              FROM menu_items m JOIN restaurants r ON r.id = m.restaurant_id
              WHERE r.approved AND m.available
              ORDER BY m.category, m.photo_id IS NULL, m.sold DESC) c
            ORDER BY photo_id IS NULL, dishes DESC, name LIMIT 10""").query(Category.class).list();
  }

  public List<Review> reviews(UUID id) {
    return jdbc.sql("""
            SELECT stars, comment, customer_name, created_at FROM reviews
            WHERE restaurant_id = :id ORDER BY created_at DESC LIMIT 20""").param("id", id).query(Review.class).list();
  }

  /** Call after a change is saved. If Redis is down, the old menu disappears within a minute anyway. */
  public void evict(UUID id) {
    try {
      redis.delete(key(id));
    } catch (RuntimeException e) {
      log.warn("Menu cache delete failed: {}", e.getMessage());
    }
  }

  /** Clearing the cache before the commit would let a reader store the old menu again. */
  void evictAfterCommit(UUID id) {
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override
      public void afterCommit() {
        evict(id);
      }
    });
  }

  private static String key(UUID id) {
    return "menu:v4:" + id;
  }
}
