package com.bhojanow.common.messaging;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Saves a message in the caller's transaction. Either the business change and its message are both
 * stored, or neither is. {@link OutboxPublisher} sends it afterwards.
 */
@Component
public class Outbox {
  private final JdbcClient jdbc;
  private final ObjectMapper json;

  public Outbox(JdbcClient jdbc, ObjectMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  public void add(String type, UUID orderId, Object payload) {
    var message = new Envelope(UUID.randomUUID(), type, orderId, OffsetDateTime.now(), 1, json.valueToTree(payload));
    try {
      jdbc.sql("INSERT INTO outbox_messages (type, body) VALUES (:type, :body)")
          .param("type", type)
          .param("body", json.writeValueAsString(message))
          .update();
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Could not write message " + type, e);
    }
  }
}
