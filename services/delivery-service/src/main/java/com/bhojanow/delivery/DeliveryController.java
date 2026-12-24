package com.bhojanow.delivery;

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
@RequestMapping("/api/deliveries")
@PreAuthorize("hasRole('PARTNER')")
public class DeliveryController {
  private final Deliveries deliveries;

  public DeliveryController(Deliveries deliveries) {
    this.deliveries = deliveries;
  }

  @GetMapping("/open")
  public List<Deliveries.Delivery> open() {
    return deliveries.open();
  }

  @GetMapping("/mine")
  public List<Deliveries.Delivery> mine(@AuthenticationPrincipal Jwt user) {
    return deliveries.of(id(user));
  }

  @GetMapping("/earnings")
  public Deliveries.Earnings earnings(@AuthenticationPrincipal Jwt user) {
    return deliveries.earnings(id(user));
  }

  @PostMapping("/{orderId}/accept")
  public void accept(@AuthenticationPrincipal Jwt user, @PathVariable UUID orderId) {
    deliveries.accept(orderId, id(user), user.getClaimAsString("name"));
  }

  @PostMapping("/{orderId}/pick-up")
  public void pickUp(@AuthenticationPrincipal Jwt user, @PathVariable UUID orderId) {
    deliveries.pickUp(orderId, id(user));
  }

  @PostMapping("/{orderId}/deliver")
  public void deliver(@AuthenticationPrincipal Jwt user, @PathVariable UUID orderId) {
    deliveries.deliver(orderId, id(user));
  }

  private static UUID id(Jwt user) {
    return UUID.fromString(user.getSubject());
  }
}
