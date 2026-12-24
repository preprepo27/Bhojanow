package com.bhojanow.user;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
  record Session(String accessToken, String refreshToken, UserView user) {}

  private static final SecureRandom RANDOM = new SecureRandom();

  private final JdbcClient jdbc;
  private final PasswordEncoder passwords;
  private final TokenIssuer tokens;

  AuthService(JdbcClient jdbc, PasswordEncoder passwords, TokenIssuer tokens) {
    this.jdbc = jdbc;
    this.passwords = passwords;
    this.tokens = tokens;
  }

  @Transactional
  Session register(String name, String email, String password, String role) {
    var id = UUID.randomUUID();
    if (!insert(id, name, email, password, role)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
    }
    return open(new UserView(id, name, normal(email), role, true));
  }

  /** Returns false when the email is taken. */
  boolean insert(UUID id, String name, String email, String password, String role) {
    return jdbc.sql("""
            INSERT INTO users (id, name, email, password_hash, role)
            VALUES (:id, :name, :email, :hash, :role)
            ON CONFLICT (email) DO NOTHING""")
        .param("id", id).param("name", name).param("email", normal(email))
        .param("hash", passwords.encode(password)).param("role", role)
        .update() == 1;
  }

  @Transactional
  Session login(String email, String password) {
    var hash = jdbc.sql("SELECT password_hash FROM users WHERE email = :email AND enabled")
        .param("email", normal(email)).query(String.class).optional();
    if (hash.isEmpty() || !passwords.matches(password, hash.get())) {
      // Same answer for a wrong email and a wrong password, so neither can be guessed.
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Wrong email or password.");
    }
    return open(jdbc.sql("SELECT id, name, email, role, enabled FROM users WHERE email = :email")
        .param("email", normal(email)).query(UserView.class).single());
  }

  /** Each refresh token works once and is replaced by a new one. */
  @Transactional
  Session refresh(String refreshToken) {
    var userId = jdbc.sql("""
            UPDATE refresh_tokens SET revoked = true
            WHERE token_hash = :hash AND NOT revoked AND expires_at > now()
            RETURNING user_id""")
        .param("hash", sha256(refreshToken)).query(UUID.class).optional();
    return userId
        .flatMap(id -> jdbc.sql("SELECT id, name, email, role, enabled FROM users WHERE id = :id AND enabled")
            .param("id", id).query(UserView.class).optional())
        .map(this::open)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please log in again."));
  }

  void logout(String refreshToken) {
    jdbc.sql("UPDATE refresh_tokens SET revoked = true WHERE token_hash = :hash")
        .param("hash", sha256(refreshToken)).update();
  }

  private Session open(UserView user) {
    var bytes = new byte[32];
    RANDOM.nextBytes(bytes);
    var refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    jdbc.sql("INSERT INTO refresh_tokens (token_hash, user_id, expires_at) VALUES (:hash, :user, now() + interval '7 days')")
        .param("hash", sha256(refresh)).param("user", user.id()).update();
    return new Session(tokens.accessToken(user), refresh, user);
  }

  private static String normal(String email) {
    return email.trim().toLowerCase(Locale.ROOT);
  }

  private static String sha256(String value) {
    try {
      var digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
