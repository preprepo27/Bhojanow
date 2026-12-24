package com.bhojanow.order;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class DistanceTest {
  private static final Distance.Point SHOLINGANALLUR = new Distance.Point(12.9004, 80.2281);
  private static final Distance.Point KARAPAKKAM = new Distance.Point(12.9146, 80.2302);

  @Test
  void measuresARealTripInBothDirections() {
    assertEquals(2.07, Distance.roadKm(SHOLINGANALLUR, KARAPAKKAM), 0.02);
    assertEquals(Distance.roadKm(SHOLINGANALLUR, KARAPAKKAM), Distance.roadKm(KARAPAKKAM, SHOLINGANALLUR), 1e-9);
    assertEquals(0, Distance.roadKm(KARAPAKKAM, KARAPAKKAM), 1e-9);
  }

  @Test
  void chargesMoreOnlyAfterThreeKilometres() {
    assertEquals(3_000, Distance.feePaise(0));
    assertEquals(3_000, Distance.feePaise(3));
    assertEquals(3_800, Distance.feePaise(3.1));
    assertEquals(4_600, Distance.feePaise(5));
  }

  @Test
  void longerTripsTakeLonger() {
    assertEquals(5, Distance.travelMinutes(0));
    assertEquals(20, Distance.travelMinutes(5));
  }
}
