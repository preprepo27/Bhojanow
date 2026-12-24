package com.bhojanow.common.messaging;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.OffsetDateTime;
import java.util.UUID;

/** The shape of every message on the queue. */
public record Envelope(UUID messageId, String type, UUID orderId, OffsetDateTime occurredAt, int version,
    JsonNode payload) {

  /** Reads a required text field, so a malformed message fails loudly. */
  public String text(String field) {
    return payload.required(field).asText();
  }

  public UUID uuid(String field) {
    return UUID.fromString(text(field));
  }

  public long number(String field) {
    return payload.required(field).asLong();
  }
}
