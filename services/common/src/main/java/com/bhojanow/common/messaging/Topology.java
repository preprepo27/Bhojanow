package com.bhojanow.common.messaging;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Declarable;
import org.springframework.amqp.core.Declarables;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Every service declares every queue. If only the owner declared its queue, messages sent before
 * that service first started would be dropped, because RabbitMQ had nowhere to put them.
 */
@Configuration
@EnableScheduling
class Topology {

  @Bean
  Declarables queues() {
    var exchange = new TopicExchange(Routes.EXCHANGE);
    List<Declarable> all = new ArrayList<>(List.of(exchange, QueueBuilder.durable(Routes.DEAD_LETTERS).build()));
    for (Map.Entry<String, List<String>> route : Routes.QUEUES.entrySet()) {
      var queue = QueueBuilder.durable(route.getKey())
          .deadLetterExchange("")
          .deadLetterRoutingKey(Routes.DEAD_LETTERS)
          .build();
      all.add(queue);
      route.getValue().forEach(type -> all.add(BindingBuilder.bind(queue).to(exchange).with(type)));
    }
    return new Declarables(all);
  }

  @Bean
  Jackson2JsonMessageConverter messageConverter(ObjectMapper json) {
    return new Jackson2JsonMessageConverter(json);
  }
}
