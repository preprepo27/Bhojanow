package com.bhojanow.restaurant;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** The owner's own restaurant and menu. Every query is limited to the logged-in owner. */
@RestController
@RequestMapping("/api/restaurants/mine")
@PreAuthorize("hasRole('RESTAURANT')")
public class OwnerController {
  public record Profile(@NotBlank @Size(max = 80) String name, @NotBlank @Size(max = 60) String cuisine,
      @NotBlank @Size(max = 80) String area, @Min(5) @Max(90) int prepMinutes,
      @DecimalMin("-90") @DecimalMax("90") BigDecimal lat, @DecimalMin("-180") @DecimalMax("180") BigDecimal lng) {}

  public record Open(boolean open) {}

  public record Item(@NotBlank @Size(max = 80) String name, @NotNull @Size(max = 300) String description,
      @NotBlank @Size(max = 40) String category,
      @Min(100) @Max(1_000_000) long pricePaise, boolean veg, boolean available) {}

  private final JdbcClient jdbc;
  private final Catalog catalog;

  public OwnerController(JdbcClient jdbc, Catalog catalog) {
    this.jdbc = jdbc;
    this.catalog = catalog;
  }

  @GetMapping
  public Catalog.Menu mine(@AuthenticationPrincipal Jwt user) {
    return catalog.menu(restaurantOf(user)).orElseThrow();
  }

  /** Leaving the position out keeps the one already saved. */
  @PutMapping
  public Catalog.Menu save(@AuthenticationPrincipal Jwt user, @Valid @RequestBody Profile p) {
    if ((p.lat() == null) != (p.lng() == null)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A position needs both latitude and longitude.");
    }
    jdbc.sql("""
            INSERT INTO restaurants (id, owner_id, name, cuisine, area, prep_minutes, lat, lng)
            VALUES (:id, :owner, :name, :cuisine, :area, :prep, :lat, :lng)
            ON CONFLICT (owner_id) DO UPDATE SET name = excluded.name, cuisine = excluded.cuisine, area = excluded.area,
              prep_minutes = excluded.prep_minutes,
              lat = coalesce(excluded.lat, restaurants.lat), lng = coalesce(excluded.lng, restaurants.lng)""")
        .param("id", UUID.randomUUID()).param("owner", UUID.fromString(user.getSubject()))
        .param("name", p.name()).param("cuisine", p.cuisine()).param("area", p.area()).param("prep", p.prepMinutes())
        .param("lat", number(p.lat())).param("lng", number(p.lng())).update();
    return changed(user);
  }

  @PostMapping("/open")
  public Catalog.Menu setOpen(@AuthenticationPrincipal Jwt user, @RequestBody Open body) {
    jdbc.sql("UPDATE restaurants SET open = :open WHERE id = :id")
        .param("open", body.open()).param("id", restaurantOf(user)).update();
    return changed(user);
  }

  @PostMapping("/menu")
  public Catalog.Menu addItem(@AuthenticationPrincipal Jwt user, @Valid @RequestBody Item i) {
    jdbc.sql("""
            INSERT INTO menu_items (id, restaurant_id, name, description, category, price_paise, veg, available)
            VALUES (:id, :restaurant, :name, :description, :category, :price, :veg, :available)""")
        .param("id", UUID.randomUUID()).param("restaurant", restaurantOf(user))
        .param("name", i.name()).param("description", i.description()).param("category", i.category().trim()).param("price", i.pricePaise())
        .param("veg", i.veg()).param("available", i.available()).update();
    return changed(user);
  }

  @PutMapping("/menu/{itemId}")
  public Catalog.Menu updateItem(@AuthenticationPrincipal Jwt user, @PathVariable UUID itemId,
      @Valid @RequestBody Item i) {
    int updated = jdbc.sql("""
            UPDATE menu_items SET name = :name, description = :description, category = :category, price_paise = :price,
              veg = :veg, available = :available
            WHERE id = :id AND restaurant_id = :restaurant""")
        .param("id", itemId).param("restaurant", restaurantOf(user))
        .param("name", i.name()).param("description", i.description()).param("category", i.category().trim()).param("price", i.pricePaise())
        .param("veg", i.veg()).param("available", i.available()).update();
    if (updated == 0) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item not found.");
    }
    return changed(user);
  }

  @DeleteMapping("/menu/{itemId}")
  public Catalog.Menu deleteItem(@AuthenticationPrincipal Jwt user, @PathVariable UUID itemId) {
    jdbc.sql("DELETE FROM menu_items WHERE id = :id AND restaurant_id = :restaurant")
        .param("id", itemId).param("restaurant", restaurantOf(user)).update();
    return changed(user);
  }

  private static Double number(BigDecimal value) {
    return value == null ? null : value.doubleValue();
  }

  private Catalog.Menu changed(Jwt user) {
    var id = restaurantOf(user);
    catalog.evict(id);
    return catalog.menu(id).orElseThrow();
  }

  private UUID restaurantOf(Jwt user) {
    return jdbc.sql("SELECT id FROM restaurants WHERE owner_id = :owner")
        .param("owner", UUID.fromString(user.getSubject())).query(UUID.class).optional()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Set up your restaurant first."));
  }
}
