package com.bhojanow.order;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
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
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
  public record Item(@NotNull UUID itemId, @Min(1) @Max(20) int quantity) {}

  // TEST_DECLINE lets a demo show a failed payment.
  public record NewOrder(@NotNull UUID restaurantId, @NotBlank @Size(max = 300) String address,
      @NotBlank @Pattern(regexp = "UPI|CARD|TEST_DECLINE") String paymentMethod,
      @NotEmpty @Size(max = 30) List<@Valid @NotNull Item> items) {}

  private final OrderPlacement placement;
  private final OrderSaga saga;
  private final Orders orders;

  public OrderController(OrderPlacement placement, OrderSaga saga, Orders orders) {
    this.placement = placement;
    this.saga = saga;
    this.orders = orders;
  }

  @PostMapping
  @PreAuthorize("hasRole('CUSTOMER')")
  public Orders.Detail place(@AuthenticationPrincipal Jwt user, @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody NewOrder body) {
    if (key.isBlank() || key.length() > 64) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency-Key must be 1 to 64 characters.");
    }
    var picks = body.items().stream().map(i -> new OrderPlacement.Pick(i.itemId(), i.quantity())).toList();
    var id = placement.place(id(user), key,
        new OrderPlacement.Request(body.restaurantId(), body.address(), body.paymentMethod(), picks));
    return orders.detail(id).orElseThrow();
  }

  @GetMapping
  @PreAuthorize("hasRole('CUSTOMER')")
  public List<Orders.Summary> mine(@AuthenticationPrincipal Jwt user) {
    return orders.of(id(user));
  }

  @GetMapping("/{id}")
  @PreAuthorize("hasAnyRole('CUSTOMER','ADMIN')")
  public Orders.Detail one(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
    // Someone else's order looks the same as one that doesn't exist.
    return orders.detail(id)
        .filter(d -> d.order().customerId().equals(id(user)) || user.getClaimAsStringList("roles").contains("ADMIN"))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found."));
  }

  @PostMapping("/{id}/cancel")
  @PreAuthorize("hasRole('CUSTOMER')")
  public void cancel(@AuthenticationPrincipal Jwt user, @PathVariable UUID id) {
    saga.cancelByCustomer(id, id(user));
  }

  @GetMapping("/admin/latest")
  @PreAuthorize("hasRole('ADMIN')")
  public List<Orders.Summary> latest() {
    return orders.latest();
  }

  @GetMapping("/admin/counts")
  @PreAuthorize("hasRole('ADMIN')")
  public List<Orders.Count> counts() {
    return orders.counts();
  }

  @PostMapping("/admin/{id}/cancel")
  @PreAuthorize("hasRole('ADMIN')")
  public void cancelAny(@PathVariable UUID id) {
    saga.cancelByAdmin(id);
  }

  private static UUID id(Jwt user) {
    return UUID.fromString(user.getSubject());
  }
}
