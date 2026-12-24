package com.bhojanow.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * The short-lived access token goes in the answer. The long-lived refresh token goes in a cookie that
 * page scripts can't read, so an injected script can't steal a login that lasts a week.
 */
@RestController
@RequestMapping("/api/auth")
class AuthController {
  // BCrypt reads only the first 72 bytes, so longer passwords are refused. ADMIN can't be chosen here.
  record Register(@NotBlank @Size(max = 80) String name, @NotBlank @Email @Size(max = 200) String email,
      @NotBlank @Size(min = 10, max = 72) String password,
      @NotBlank @Pattern(regexp = "CUSTOMER|RESTAURANT|PARTNER") String role) {}

  record Login(@NotBlank @Size(max = 200) String email, @NotBlank @Size(max = 200) String password) {}

  record Answer(String accessToken, UserView user) {}

  private static final String COOKIE = "bhojanow_refresh";
  /** Set by nginx to the scheme the visitor used, because the last step to this service is plain HTTP. */
  private static final String SCHEME = "X-Client-Scheme";

  private final AuthService auth;

  AuthController(AuthService auth) {
    this.auth = auth;
  }

  @PostMapping("/register")
  ResponseEntity<Answer> register(@Valid @RequestBody Register r,
      @RequestHeader(name = SCHEME, defaultValue = "http") String scheme) {
    return answer(auth.register(r.name(), r.email(), r.password(), r.role()), scheme);
  }

  @PostMapping("/login")
  ResponseEntity<Answer> login(@Valid @RequestBody Login r,
      @RequestHeader(name = SCHEME, defaultValue = "http") String scheme) {
    return answer(auth.login(r.email(), r.password()), scheme);
  }

  @PostMapping("/refresh")
  ResponseEntity<Answer> refresh(@CookieValue(name = COOKIE, defaultValue = "") String token,
      @RequestHeader(name = SCHEME, defaultValue = "http") String scheme) {
    if (token.isBlank()) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please log in again.");
    }
    return answer(auth.refresh(token), scheme);
  }

  @PostMapping("/logout")
  ResponseEntity<Void> logout(@CookieValue(name = COOKIE, defaultValue = "") String token,
      @RequestHeader(name = SCHEME, defaultValue = "http") String scheme) {
    auth.logout(token);
    return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO, scheme)).build();
  }

  private static ResponseEntity<Answer> answer(AuthService.Session session, String scheme) {
    return ResponseEntity.ok()
        .header(HttpHeaders.SET_COOKIE, cookie(session.refreshToken(), AuthService.REFRESH_LIFETIME, scheme))
        .body(new Answer(session.accessToken(), session.user()));
  }

  private static String cookie(String value, Duration age, String scheme) {
    return ResponseCookie.from(COOKIE, value).httpOnly(true).secure(scheme.equals("https")).sameSite("Strict")
        .path("/api/auth").maxAge(age).build().toString();
  }
}
