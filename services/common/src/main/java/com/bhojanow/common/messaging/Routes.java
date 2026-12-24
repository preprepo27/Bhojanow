package com.bhojanow.common.messaging;

import java.util.List;
import java.util.Map;

/** Which queue receives which message type. */
public final class Routes {
  public static final String EXCHANGE = "bhojanow";
  public static final String DEAD_LETTERS = "dead-letters";

  public static final Map<String, List<String>> QUEUES = Map.of(
      "order.queue", List.of(
          "payment.succeeded", "payment.failed", "payment.refunded",
          "restaurant.accepted", "restaurant.rejected", "restaurant.ready",
          "delivery.assigned", "delivery.unassigned", "delivery.picked-up", "delivery.delivered"),
      "payment.queue", List.of("payment.charge", "payment.refund"),
      "restaurant.queue", List.of("restaurant.confirm", "restaurant.cancel", "order.rated"),
      "delivery.queue", List.of("delivery.assign", "delivery.ready", "delivery.cancel"),
      "notification.queue", List.of("order.status-changed", "delivery.unassigned"));

  private Routes() {}
}
