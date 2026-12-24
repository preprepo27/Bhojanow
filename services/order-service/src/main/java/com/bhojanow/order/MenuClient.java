package com.bhojanow.order;

import java.util.List;
import java.util.UUID;

/** What the order service needs to know from the restaurant service. */
public interface MenuClient {
  record Restaurant(UUID id, String name, boolean open, int prepMinutes, Double lat, Double lng) {}

  record MenuItem(UUID id, String name, long pricePaise, boolean available) {}

  record Menu(Restaurant restaurant, List<MenuItem> items) {}

  Menu menu(UUID restaurantId);
}
