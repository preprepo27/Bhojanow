package com.bhojanow.notification;

import com.bhojanow.common.messaging.Envelope;
import com.bhojanow.common.messaging.Routes;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Stores messages that failed every retry, and sends one back when an admin asks. */
@Service
public class DeadLetters {
  public record Letter(long id, String queue, String type, String body, OffsetDateTime receivedAt,
      OffsetDateTime replayedAt) {}

  private final JdbcClient jdbc;
  private final RabbitTemplate rabbit;
  private final ObjectMapper json;

  public DeadLetters(JdbcClient jdbc, RabbitTemplate rabbit, ObjectMapper json) {
    this.jdbc = jdbc;
    this.rabbit = rabbit;
    this.json = json;
  }

  @RabbitListener(queues = Routes.DEAD_LETTERS)
  @Transactional
  public void receive(@Payload Envelope message, @Header("x-first-death-queue") String queue)
      throws JsonProcessingException {
    jdbc.sql("INSERT INTO dead_letters (queue, type, body) VALUES (:queue, :type, :body)")
        .param("queue", queue).param("type", message.type()).param("body", json.writeValueAsString(message)).update();
  }

  public List<Letter> latest() {
    return jdbc.sql("""
            SELECT id, queue, type, body, received_at, replayed_at FROM dead_letters
            ORDER BY replayed_at IS NOT NULL, id DESC LIMIT 100""").query(Letter.class).list();
  }

  /** Goes only to the queue where it failed, not to every service that listens for this type. */
  @Transactional
  public void replay(long id) throws JsonProcessingException {
    var letter = jdbc.sql("""
            UPDATE dead_letters SET replayed_at = now() WHERE id = :id AND replayed_at IS NULL
            RETURNING id, queue, type, body, received_at, replayed_at""")
        .param("id", id).query(Letter.class).optional()
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "This message was already replayed."));
    rabbit.convertAndSend("", letter.queue(), json.readValue(letter.body(), Envelope.class));
  }
}
