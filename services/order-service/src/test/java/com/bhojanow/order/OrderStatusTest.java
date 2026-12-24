package com.bhojanow.order;

import static com.bhojanow.order.OrderStatus.*;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

class OrderStatusTest {

  @Test
  void happyPathIsAllowedStepByStep() {
    var path = List.of(CREATED, PAID, ACCEPTED, READY, PICKED_UP, DELIVERED);
    for (int i = 0; i < path.size() - 1; i++) {
      assertTrue(path.get(i).canMoveTo(path.get(i + 1)));
    }
  }

  @Test
  void stepsCannotBeSkippedOrReversed() {
    assertFalse(CREATED.canMoveTo(ACCEPTED));
    assertFalse(READY.canMoveTo(ACCEPTED));
  }

  @Test
  void foodAlreadyPickedUpCannotBeCancelled() {
    assertFalse(PICKED_UP.canMoveTo(CANCELLED));
    assertFalse(DELIVERED.canMoveTo(CANCELLED));
  }

  @Test
  void onlyPaidOrdersAreRefunded() {
    assertFalse(CREATED.refundable());
    assertTrue(PAID.refundable());
    assertTrue(READY.refundable());
  }
}
