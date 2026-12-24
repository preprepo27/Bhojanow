package com.bhojanow.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.cloud.gateway.support.ipresolver.XForwardedRemoteAddressResolver;
import org.springframework.context.annotation.Bean;
import reactor.core.publisher.Mono;

@SpringBootApplication
public class GatewayApplication {
  public static void main(String[] args) {
    SpringApplication.run(GatewayApplication.class, args);
  }

  /** Rate limits count per visitor. One proxy (nginx) sits in front, so trust one forwarded address. */
  @Bean
  KeyResolver visitorAddress() {
    var resolver = XForwardedRemoteAddressResolver.maxTrustedIndex(1);
    return exchange -> Mono.just(resolver.resolve(exchange).getAddress().getHostAddress());
  }
}
