package com.bhojanow.user;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Sends no messages, so it leaves the messaging package out. */
@SpringBootApplication(scanBasePackages = {"com.bhojanow.user", "com.bhojanow.common.web"})
public class UserApplication {
  public static void main(String[] args) {
    SpringApplication.run(UserApplication.class, args);
  }
}
