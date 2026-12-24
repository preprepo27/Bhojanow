package com.bhojanow.restaurant;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Public browsing, the internal price lookup, and admin approval. */
@RestController
public class BrowseController {
  public record Approval(boolean approved) {}

  private final Catalog catalog;
  private final JdbcClient jdbc;

  public BrowseController(Catalog catalog, JdbcClient jdbc) {
    this.catalog = catalog;
    this.jdbc = jdbc;
  }

  @GetMapping("/api/restaurants")
  public List<Catalog.Restaurant> search(@RequestParam(name = "q", defaultValue = "") String q) {
    return catalog.search(q);
  }

  @GetMapping("/api/restaurants/{id}")
  public Catalog.Menu menu(@PathVariable UUID id) {
    return catalog.cachedMenu(id).filter(m -> m.restaurant().approved()).orElseThrow(BrowseController::notFound);
  }

  @GetMapping("/api/restaurants/{id}/reviews")
  public List<Catalog.Review> reviews(@PathVariable UUID id) {
    return catalog.reviews(id);
  }

  @GetMapping("/api/restaurants/dishes")
  public List<Catalog.Dish> dishes() {
    return catalog.dishesToTry();
  }

  @GetMapping("/api/restaurants/categories")
  public List<Catalog.Category> categories() {
    return catalog.categories();
  }

  @GetMapping("/api/restaurants/favourites")
  @PreAuthorize("hasRole('CUSTOMER')")
  public List<UUID> favourites(@AuthenticationPrincipal Jwt user) {
    return jdbc.sql("SELECT restaurant_id FROM favourites WHERE user_id = :user")
        .param("user", UUID.fromString(user.getSubject())).query(UUID.class).list();
  }

  @PostMapping("/api/restaurants/{id}/favourite")
  @PreAuthorize("hasRole('CUSTOMER')")
  public void addFavourite(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
    jdbc.sql("""
            INSERT INTO favourites (user_id, restaurant_id) SELECT :user, id FROM restaurants WHERE id = :id AND approved
            ON CONFLICT DO NOTHING""")
        .param("user", UUID.fromString(user.getSubject())).param("id", id).update();
  }

  @DeleteMapping("/api/restaurants/{id}/favourite")
  @PreAuthorize("hasRole('CUSTOMER')")
  public void removeFavourite(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
    jdbc.sql("DELETE FROM favourites WHERE user_id = :user AND restaurant_id = :id")
        .param("user", UUID.fromString(user.getSubject())).param("id", id).update();
  }

  @GetMapping("/internal/restaurants/{id}")
  public Catalog.Menu current(@PathVariable UUID id) {
    return catalog.menu(id).filter(m -> m.restaurant().approved()).orElseThrow(BrowseController::notFound);
  }

  @GetMapping("/api/restaurants/admin/all")
  @PreAuthorize("hasRole('ADMIN')")
  public List<Catalog.Restaurant> all() {
    return jdbc.sql(Catalog.RESTAURANTS + "ORDER BY approved, name LIMIT 200")
        .query(Catalog.Restaurant.class).list();
  }

  @PostMapping("/api/restaurants/admin/{id}/approval")
  @PreAuthorize("hasRole('ADMIN')")
  public Map<String, Boolean> approve(@PathVariable UUID id, @RequestBody Approval body) {
    int changed = jdbc.sql("UPDATE restaurants SET approved = :approved WHERE id = :id")
        .param("approved", body.approved()).param("id", id).update();
    if (changed == 0) {
      throw notFound();
    }
    catalog.evict(id);
    return Map.of("approved", body.approved());
  }

  private static ResponseStatusException notFound() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, "Restaurant not found.");
  }
}
