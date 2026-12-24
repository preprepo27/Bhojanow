package com.bhojanow.order;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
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
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
  public record Item(@NotNull UUID itemId, @Min(1) @Max(20) int quantity) {}

  // TEST_DECLINE lets a demo show a failed payment.
  public record NewOrder(@NotNull UUID restaurantId, @NotBlank @Size(max = 300) String address, @NotNull @Valid Place place,
      @NotBlank @Pattern(regexp = "UPI|CARD|TEST_DECLINE") String paymentMethod,
      @Size(max = 20) String offerCode, @NotEmpty @Size(max = 30) List<@Valid @NotNull Item> items) {}

  public record Place(@NotNull @DecimalMin("-90") @DecimalMax("90") BigDecimal lat,
      @NotNull @DecimalMin("-180") @DecimalMax("180") BigDecimal lng) {}

  /** The place may be missing until the customer has chosen one. */
  public record Quote(@NotNull UUID restaurantId, @Valid Place place, @Size(max = 20) String offerCode,
      @NotEmpty @Size(max = 30) List<@Valid @NotNull Item> items) {}

  public record Rating(@Min(1) @Max(5) int stars, @NotNull @Size(max = 500) String comment) {}

  public record NewOffer(@NotBlank @Pattern(regexp = "[A-Z0-9]{3,20}") String code, @Min(1) @Max(100) int percent,
      @Min(100) long maxDiscountPaise, @Min(0) long minItemsPaise, boolean firstOrderOnly, boolean active) {}

  private final OrderPlacement placement;
  private final OrderSaga saga;
  private final Orders orders;
  private final Offers offers;
  private final OrderRatings ratings;

  public OrderController(OrderPlacement placement, OrderSaga saga, Orders orders, Offers offers,
      OrderRatings ratings) {
    this.placement = placement;
    this.saga = saga;
    this.orders = orders;
    this.offers = offers;
    this.ratings = ratings;
  }

  @PostMapping
  @PreAuthorize("hasRole('CUSTOMER')")
  public Orders.Detail place(@AuthenticationPrincipal Jwt user, @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody NewOrder body) {
    if (key.isBlank() || key.length() > 64) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency-Key must be 1 to 64 characters.");
    }
    var id = placement.place(id(user), key,
        new OrderPlacement.Request(body.restaurantId(), body.address(), point(body.place()), body.paymentMethod(), body.offerCode(),
            picks(body.items())));
    return orders.detail(id).orElseThrow();
  }

  @PostMapping("/quote")
  @PreAuthorize("hasRole('CUSTOMER')")
  public OrderPlacement.Bill quote(@AuthenticationPrincipal Jwt user, @Valid @RequestBody Quote body) {
    return placement.quote(id(user), body.restaurantId(), point(body.place()), picks(body.items()), body.offerCode());
  }

  @PostMapping("/{id}/rating")
  @PreAuthorize("hasRole('CUSTOMER')")
  public void rate(@AuthenticationPrincipal Jwt user, @PathVariable UUID id, @Valid @RequestBody Rating body) {
    ratings.rate(id, id(user), user.getClaimAsString("name"), body.stars(), body.comment());
  }

  /** Open to visitors who haven't logged in. */
  @GetMapping("/offers")
  public List<Offers.Offer> offers() {
    return offers.active();
  }

  @GetMapping("/admin/offers")
  @PreAuthorize("hasRole('ADMIN')")
  public List<Offers.Offer> allOffers() {
    return offers.all();
  }

  @PostMapping("/admin/offers")
  @PreAuthorize("hasRole('ADMIN')")
  public void saveOffer(@Valid @RequestBody NewOffer o) {
    offers.save(new Offers.Offer(o.code(), o.percent(), o.maxDiscountPaise(), o.minItemsPaise(), o.firstOrderOnly(), o.active()));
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

  private static Distance.Point point(Place place) {
    return place == null ? null : new Distance.Point(place.lat().doubleValue(), place.lng().doubleValue());
  }

  private static List<OrderPlacement.Pick> picks(List<Item> items) {
    return items.stream().map(i -> new OrderPlacement.Pick(i.itemId(), i.quantity())).toList();
  }

  private static UUID id(Jwt user) {
    return UUID.fromString(user.getSubject());
  }
}
