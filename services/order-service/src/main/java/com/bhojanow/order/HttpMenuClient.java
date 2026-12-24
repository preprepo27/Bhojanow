package com.bhojanow.order;

import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

@Component
class HttpMenuClient implements MenuClient {
  private final RestClient http;

  HttpMenuClient(RestClient.Builder builder, @Value("${bhojanow.restaurant-service-url}") String url) {
    var factory = new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofSeconds(1));
    factory.setReadTimeout(Duration.ofSeconds(2));
    this.http = builder.baseUrl(url).requestFactory(factory).build();
  }

  @Override
  public Menu menu(UUID restaurantId) {
    try {
      return http.get().uri("/internal/restaurants/{id}", restaurantId).retrieve().body(Menu.class);
    } catch (HttpClientErrorException.NotFound e) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Restaurant not found.");
    } catch (RestClientException e) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Menus are unavailable right now. Please try again.");
    }
  }
}
