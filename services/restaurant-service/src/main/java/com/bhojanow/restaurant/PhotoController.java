package com.bhojanow.restaurant;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/restaurants")
public class PhotoController {
  public record Saved(UUID photoId) {}

  public record Credit(String dish, String credit) {}

  private final JdbcClient jdbc;
  private final Catalog catalog;

  public PhotoController(JdbcClient jdbc, Catalog catalog) {
    this.jdbc = jdbc;
    this.catalog = catalog;
  }

  /** A new photo always gets a new id, so browsers may keep each one for a year. */
  @GetMapping("/photos/{id}")
  public ResponseEntity<byte[]> photo(@PathVariable UUID id) {
    var bytes = jdbc.sql("SELECT bytes FROM photos WHERE id = :id").param("id", id).query(byte[].class).optional()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found."));
    return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG)
        .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable()).body(bytes);
  }

  @GetMapping("/photos/credits")
  public List<Credit> credits() {
    return jdbc.sql("""
            SELECT DISTINCT m.name AS dish, p.credit FROM photos p JOIN menu_items m ON m.photo_id = p.id
            WHERE p.credit <> '' ORDER BY m.name""").query(Credit.class).list();
  }

  @PutMapping("/mine/photo")
  @PreAuthorize("hasRole('RESTAURANT')")
  @Transactional
  public Saved restaurantPhoto(@AuthenticationPrincipal Jwt user, @RequestBody byte[] upload,
      @RequestParam(name = "credit", defaultValue = "") String credit) {
    var restaurant = restaurantOf(user);
    var old = jdbc.sql("SELECT photo_id FROM restaurants WHERE id = :id AND photo_id IS NOT NULL")
        .param("id", restaurant).query(UUID.class).list();
    var photo = store(restaurant, upload, credit);
    jdbc.sql("UPDATE restaurants SET photo_id = :photo WHERE id = :id")
        .param("photo", photo).param("id", restaurant).update();
    old.forEach(this::remove);
    catalog.evictAfterCommit(restaurant);
    return new Saved(photo);
  }

  @PutMapping("/mine/menu/{itemId}/photo")
  @PreAuthorize("hasRole('RESTAURANT')")
  @Transactional
  public Saved dishPhoto(@AuthenticationPrincipal Jwt user, @PathVariable UUID itemId, @RequestBody byte[] upload,
      @RequestParam(name = "credit", defaultValue = "") String credit) {
    var restaurant = restaurantOf(user);
    var old = jdbc.sql("SELECT photo_id FROM menu_items WHERE id = :id AND photo_id IS NOT NULL AND restaurant_id = :restaurant")
        .param("id", itemId).param("restaurant", restaurant).query(UUID.class).list();
    var photo = store(restaurant, upload, credit);
    int changed = jdbc.sql("UPDATE menu_items SET photo_id = :photo WHERE id = :id AND restaurant_id = :restaurant")
        .param("photo", photo).param("id", itemId).param("restaurant", restaurant).update();
    if (changed == 0) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item not found.");
    }
    old.forEach(this::remove);
    catalog.evictAfterCommit(restaurant);
    return new Saved(photo);
  }

  private UUID store(UUID restaurant, byte[] upload, String credit) {
    byte[] clean;
    try {
      clean = PhotoCleaner.clean(upload);
    } catch (IllegalArgumentException e) {
      throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, e.getMessage());
    }
    var id = UUID.randomUUID();
    jdbc.sql("INSERT INTO photos (id, restaurant_id, bytes, credit) VALUES (:id, :restaurant, :bytes, :credit)")
        .param("id", id).param("restaurant", restaurant).param("bytes", clean)
        .param("credit", credit.length() > 200 ? credit.substring(0, 200) : credit).update();
    return id;
  }

  private void remove(UUID photo) {
    jdbc.sql("DELETE FROM photos WHERE id = :id").param("id", photo).update();
  }

  private UUID restaurantOf(Jwt user) {
    return jdbc.sql("SELECT id FROM restaurants WHERE owner_id = :owner")
        .param("owner", UUID.fromString(user.getSubject())).query(UUID.class).optional()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Set up your restaurant first."));
  }
}
