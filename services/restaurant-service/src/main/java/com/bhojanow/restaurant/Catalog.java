package com.bhojanow.restaurant;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Reads restaurants and menus. Customer pages go through Redis; order pricing never does. */
@Component
public class Catalog {
  public record Restaurant(UUID id, String name, String cuisine, String area, boolean open, boolean approved) {}

  public record MenuItem(UUID id, String name, String description, long pricePaise, boolean veg, boolean available) {}

  public record Menu(Restaurant restaurant, List<MenuItem> items) {}

  private static final Logger log = LoggerFactory.getLogger(Catalog.class);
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
    return jdbc.sql("""
            SELECT id, name, cuisine, area, open, approved FROM restaurants r
            WHERE approved AND (name ILIKE :like OR cuisine ILIKE :like OR area ILIKE :like
              OR EXISTS (SELECT 1 FROM menu_items m WHERE m.restaurant_id = r.id AND m.name ILIKE :like))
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
    return jdbc.sql("SELECT id, name, cuisine, area, open, approved FROM restaurants WHERE id = :id")
        .param("id", id).query(Restaurant.class).optional()
        .map(r -> new Menu(r, jdbc.sql("""
                SELECT id, name, description, price_paise, veg, available FROM menu_items
                WHERE restaurant_id = :id ORDER BY name""")
            .param("id", id).query(MenuItem.class).list()));
  }

  /** Call after a change is saved. If Redis is down, the old menu disappears within a minute anyway. */
  public void evict(UUID id) {
    try {
      redis.delete(key(id));
    } catch (RuntimeException e) {
      log.warn("Menu cache delete failed: {}", e.getMessage());
    }
  }

  private static String key(UUID id) {
    return "menu:" + id;
  }
}
