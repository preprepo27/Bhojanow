package com.bhojanow.restaurant;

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
@RequestMapping("/api/restaurants/mine/orders")
@PreAuthorize("hasRole('RESTAURANT')")
public class KitchenController {
  private final Kitchen kitchen;

  public KitchenController(Kitchen kitchen) {
    this.kitchen = kitchen;
  }

  @GetMapping
  public List<Kitchen.Ticket> tickets(@AuthenticationPrincipal Jwt user) {
    return kitchen.tickets(owner(user));
  }

  @PostMapping("/{id}/accept")
  public void accept(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
    kitchen.accept(owner(user), id);
  }

  @PostMapping("/{id}/reject")
  public void reject(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
    kitchen.reject(owner(user), id);
  }

  @PostMapping("/{id}/ready")
  public void ready(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
    kitchen.ready(owner(user), id);
  }

  private static UUID owner(Jwt user) {
    return UUID.fromString(user.getSubject());
  }
}
