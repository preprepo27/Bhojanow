package com.bhojanow.notification;

import com.fasterxml.jackson.core.JsonProcessingException;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
  private final Notifications notifications;
  private final DeadLetters deadLetters;

  public NotificationController(Notifications notifications, DeadLetters deadLetters) {
    this.notifications = notifications;
    this.deadLetters = deadLetters;
  }

  @GetMapping
  @PreAuthorize("isAuthenticated()")
  public List<Notifications.Item> mine(@AuthenticationPrincipal Jwt user) {
    return notifications.of(id(user), admin(user));
  }

  @PostMapping("/seen")
  @PreAuthorize("isAuthenticated()")
  public void seen(@AuthenticationPrincipal Jwt user) {
    notifications.markSeen(id(user), admin(user));
  }

  @GetMapping("/dead-letters")
  @PreAuthorize("hasRole('ADMIN')")
  public List<DeadLetters.Letter> deadLetters() {
    return deadLetters.latest();
  }

  @PostMapping("/dead-letters/{id}/replay")
  @PreAuthorize("hasRole('ADMIN')")
  public void replay(@PathVariable long id) throws JsonProcessingException {
    deadLetters.replay(id);
  }

  private static UUID id(Jwt user) {
    return UUID.fromString(user.getSubject());
  }

  private static boolean admin(Jwt user) {
    return user.getClaimAsStringList("roles").contains("ADMIN");
  }
}
