package com.bhojanow.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
class AuthController {
  // BCrypt reads only the first 72 bytes, so longer passwords are refused. ADMIN can't be chosen here.
  record Register(@NotBlank @Size(max = 80) String name, @NotBlank @Email @Size(max = 200) String email,
      @NotBlank @Size(min = 10, max = 72) String password,
      @NotBlank @Pattern(regexp = "CUSTOMER|RESTAURANT|PARTNER") String role) {}

  record Login(@NotBlank String email, @NotBlank String password) {}

  record Refresh(@NotBlank String refreshToken) {}

  private final AuthService auth;

  AuthController(AuthService auth) {
    this.auth = auth;
  }

  @PostMapping("/register")
  AuthService.Session register(@Valid @RequestBody Register r) {
    return auth.register(r.name(), r.email(), r.password(), r.role());
  }

  @PostMapping("/login")
  AuthService.Session login(@Valid @RequestBody Login r) {
    return auth.login(r.email(), r.password());
  }

  @PostMapping("/refresh")
  AuthService.Session refresh(@Valid @RequestBody Refresh r) {
    return auth.refresh(r.refreshToken());
  }

  @PostMapping("/logout")
  void logout(@Valid @RequestBody Refresh r) {
    auth.logout(r.refreshToken());
  }
}
