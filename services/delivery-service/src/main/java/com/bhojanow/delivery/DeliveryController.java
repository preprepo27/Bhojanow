package com.bhojanow.delivery;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/deliveries")
@PreAuthorize("hasRole('PARTNER')")
public class DeliveryController {
  private final Deliveries deliveries;

  public DeliveryController(Deliveries deliveries) {
    this.deliveries = deliveries;
  }

  public record Position(@NotNull @DecimalMin("-90") @DecimalMax("90") BigDecimal lat,
      @NotNull @DecimalMin("-180") @DecimalMax("180") BigDecimal lng) {}

  @PostMapping("/{orderId}/location")
  public void locate(@AuthenticationPrincipal Jwt user, @PathVariable UUID orderId, @Valid @RequestBody Position p) {
    deliveries.locate(orderId, id(user), p.lat().doubleValue(), p.lng().doubleValue());
  }

  /** The one page here meant for customers, so it replaces the rule on the class. */
  @GetMapping("/{orderId}/track")
  @PreAuthorize("hasRole('CUSTOMER')")
  public Deliveries.Track track(@AuthenticationPrincipal Jwt user, @PathVariable UUID orderId) {
    return deliveries.track(orderId, id(user))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "There is no delivery for this order yet."));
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
