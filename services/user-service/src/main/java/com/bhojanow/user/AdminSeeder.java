package com.bhojanow.user;

import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Creates the first admin from the environment, because nobody can register as one. */
@Component
class AdminSeeder implements ApplicationRunner {
  private final AuthService auth;
  private final String email;
  private final String password;

  AdminSeeder(AuthService auth, @Value("${bhojanow.admin-email}") String email,
      @Value("${bhojanow.admin-password}") String password) {
    this.auth = auth;
    this.email = email;
    this.password = password;
  }

  @Override
  public void run(ApplicationArguments args) {
    if (!email.isBlank() && !password.isBlank()) {
      auth.insert(UUID.randomUUID(), "Admin", email, password, "ADMIN");
    }
  }
}
