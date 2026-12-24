package com.bhojanow.common.messaging;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sends saved messages and deletes them once RabbitMQ confirms. A crash between the two sends the
 * message again, which is safe because consumers ignore repeats.
 */
@Component
public class OutboxPublisher {
  private static final Logger log = LoggerFactory.getLogger(OutboxPublisher.class);

  record Row(long id, String type, String body) {}

  private final JdbcClient jdbc;
  private final RabbitTemplate rabbit;
  private final ObjectMapper json;

  public OutboxPublisher(JdbcClient jdbc, RabbitTemplate rabbit, ObjectMapper json) {
    this.jdbc = jdbc;
    this.rabbit = rabbit;
    this.json = json;
  }

  @Scheduled(fixedDelay = 300)
  @Transactional
  public void publish() {
    // SKIP LOCKED lets several copies of a service share the work.
    List<Row> rows = jdbc.sql("SELECT id, type, body FROM outbox_messages ORDER BY id LIMIT 50 FOR UPDATE SKIP LOCKED")
        .query(Row.class).list();
    if (rows.isEmpty()) {
      return;
    }
    try {
      rabbit.invoke(channel -> {
        rows.forEach(r -> channel.convertAndSend(Routes.EXCHANGE, r.type(), read(r.body())));
        channel.waitForConfirmsOrDie(5_000);
        return null;
      });
    } catch (AmqpException e) {
      log.warn("RabbitMQ is unavailable; {} message(s) stay in the outbox: {}", rows.size(), e.getMessage());
      return;
    }
    rows.forEach(r -> jdbc.sql("DELETE FROM outbox_messages WHERE id = :id").param("id", r.id()).update());
  }

  private Envelope read(String body) {
    try {
      return json.readValue(body, Envelope.class);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Unreadable outbox message", e);
    }
  }
}
