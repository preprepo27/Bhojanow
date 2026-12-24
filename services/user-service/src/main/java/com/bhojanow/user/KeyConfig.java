package com.bhojanow.user;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.text.ParseException;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Only this service holds the private key. The others download the public half to check tokens. */
@Configuration
class KeyConfig {

  @Bean
  RSAKey signingKey(@Value("${bhojanow.signing-jwk}") String jwk) throws JOSEException, ParseException {
    return jwk.isBlank()
        ? new RSAKeyGenerator(2048).keyID(UUID.randomUUID().toString()).generate()
        : RSAKey.parse(jwk);
  }

  @Bean
  JwtEncoder jwtEncoder(RSAKey key) {
    return new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(key)));
  }

  @Bean
  JwtDecoder jwtDecoder(RSAKey key) throws JOSEException {
    return NimbusJwtDecoder.withPublicKey(key.toRSAPublicKey()).build();
  }

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @RestController
  static class JwksController {
    private final RSAKey key;

    JwksController(RSAKey key) {
      this.key = key;
    }

    @GetMapping("/.well-known/jwks.json")
    Map<String, Object> publicKeys() {
      return new JWKSet(key.toPublicJWK()).toJSONObject();
    }
  }
}
