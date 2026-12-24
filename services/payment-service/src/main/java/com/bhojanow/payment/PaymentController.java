package com.bhojanow.payment;

import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments")
@PreAuthorize("hasRole('ADMIN')")
public class PaymentController {
  private final Payments payments;

  public PaymentController(Payments payments) {
    this.payments = payments;
  }

  @GetMapping("/ledger")
  public List<Payments.Entry> ledger() {
    return payments.ledger();
  }

  @GetMapping("/totals")
  public Payments.Totals totals() {
    return payments.totals();
  }
}
