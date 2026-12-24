package com.bhojanow.common.messaging;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Receives messages for this service. The "already handled" row and the handler's own changes
 * commit together, so a failed attempt can be retried and a repeat does nothing.
 */
@Component
public class InboundListener {
  private final JdbcClient jdbc;
  private final MessageHandler handler;

  public InboundListener(JdbcClient jdbc, MessageHandler handler) {
    this.jdbc = jdbc;
    this.handler = handler;
  }

  @RabbitListener(queues = "${bhojanow.queue}")
  @Transactional
  public void receive(Envelope message) {
    int added = jdbc.sql("INSERT INTO processed_messages (message_id) VALUES (:id) ON CONFLICT DO NOTHING")
        .param("id", message.messageId())
        .update();
    if (added == 1) {
      handler.handle(message);
    }
  }
}
