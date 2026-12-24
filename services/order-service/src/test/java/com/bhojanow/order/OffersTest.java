package com.bhojanow.order;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class OffersTest {
  private static final Offers.Offer HALF = new Offers.Offer("HALF", 50, 10_000, 0, false, true);

  @Test
  void takesThePercentage() {
    assertEquals(5_000, Offers.discount(HALF, 10_000));
  }

  @Test
  void neverGoesOverTheLimit() {
    assertEquals(10_000, Offers.discount(HALF, 90_000));
  }

  @Test
  void roundsDownToWholeRupees() {
    assertEquals(4_500, Offers.discount(HALF, 9_150));
  }
}
