package com.bhojanow.restaurant;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication(scanBasePackages = {"com.bhojanow.restaurant", "com.bhojanow.common"})
public class RestaurantApplication {
  public static void main(String[] args) {
    SpringApplication.run(RestaurantApplication.class, args);
  }
}
