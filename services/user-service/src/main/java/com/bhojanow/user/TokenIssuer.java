package com.bhojanow.user;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;

@Component
class TokenIssuer {
  private static final Duration LIFETIME = Duration.ofMinutes(15);

  private final JwtEncoder encoder;

  TokenIssuer(JwtEncoder encoder) {
    this.encoder = encoder;
  }

  String accessToken(UserView user) {
    var now = Instant.now();
    var claims = JwtClaimsSet.builder()
        .issuer("bhojanow")
        .subject(user.id().toString())
        .issuedAt(now)
        .expiresAt(now.plus(LIFETIME))
        .claim("name", user.name())
        .claim("roles", List.of(user.role()))
        .build();
    var header = JwsHeader.with(SignatureAlgorithm.RS256).build();
    return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
  }
}
