package com.bhojanow.user;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/users")
@PreAuthorize("hasRole('ADMIN')")
public class UserController {
  public record Enabled(boolean enabled) {}

  private final JdbcClient jdbc;

  public UserController(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  @GetMapping
  public List<UserView> all() {
    return jdbc.sql("SELECT id, name, email, role, enabled FROM users ORDER BY created_at DESC LIMIT 200")
        .query(UserView.class).list();
  }

  /** A disabled user can't log in or refresh. An access token already issued lasts up to 15 minutes. */
  @PostMapping("/{id}/enabled")
  @Transactional
  public void setEnabled(@PathVariable UUID id, @RequestBody Enabled body) {
    int changed = jdbc.sql("UPDATE users SET enabled = :enabled WHERE id = :id AND role <> 'ADMIN'")
        .param("enabled", body.enabled()).param("id", id).update();
    if (changed == 0) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No such user, or the user is an admin.");
    }
    if (!body.enabled()) {
      jdbc.sql("UPDATE refresh_tokens SET revoked = true WHERE user_id = :id").param("id", id).update();
    }
  }
}
