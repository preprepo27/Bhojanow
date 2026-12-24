package com.bhojanow.order;

/** The only allowed moves between order states. */
public enum OrderStatus {
  CREATED, PAID, ACCEPTED, READY, PICKED_UP, DELIVERED, CANCELLED;

  public boolean canMoveTo(OrderStatus next) {
    return switch (this) {
      case CREATED -> next == PAID || next == CANCELLED;
      case PAID -> next == ACCEPTED || next == CANCELLED;
      case ACCEPTED -> next == READY || next == CANCELLED;
      case READY -> next == PICKED_UP || next == CANCELLED;
      case PICKED_UP -> next == DELIVERED;
      case DELIVERED, CANCELLED -> false;
    };
  }

  /** The customer has paid but doesn't have the food yet, so cancelling means a refund. */
  public boolean refundable() {
    return this == PAID || this == ACCEPTED || this == READY;
  }
}
