package com.sotdam.api.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.sotdam.api.user.User;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/** HS256 JWT 발급·검증. subject = 사용자 id, roles 클레임 = 역할 목록. */
@Configuration
public class JwtService {
    private final SecretKey key;
    private final Duration ttl;

    public JwtService(@Value("${sotdam.jwt.secret}") String secret, @Value("${sotdam.jwt.ttl-hours}") long ttlHours) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("sotdam.jwt.secret must be at least 32 bytes");
        this.key = new SecretKeySpec(bytes, "HmacSHA256");
        this.ttl = Duration.ofHours(ttlHours);
    }

    @Bean
    JwtDecoder jwtDecoder(RevokedUsers revoked) {
        NimbusJwtDecoder d = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        // 탈퇴한 회원의 남은 토큰은 바로 무효(토큰은 72시간 유효라 그냥 두면 탈퇴 뒤에도 쓸 수 있다)
        org.springframework.security.oauth2.core.OAuth2TokenValidator<org.springframework.security.oauth2.jwt.Jwt> notRevoked = jwt -> {
            try {
                if (revoked.contains(Long.parseLong(jwt.getSubject())))
                    return org.springframework.security.oauth2.core.OAuth2TokenValidatorResult.failure(
                            new org.springframework.security.oauth2.core.OAuth2Error("invalid_token", "account deleted", null));
            } catch (NumberFormatException e) { /* 숫자 아닌 subject 는 다른 검증이 처리 */ }
            return org.springframework.security.oauth2.core.OAuth2TokenValidatorResult.success();
        };
        d.setJwtValidator(new org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator<>(
                org.springframework.security.oauth2.jwt.JwtValidators.createDefault(), notRevoked));
        return d;
    }

    @Bean
    JwtEncoder jwtEncoder() {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }

    public String issue(JwtEncoder encoder, User user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("sotdam")
                .subject(String.valueOf(user.getId()))
                .issuedAt(now)
                .expiresAt(now.plus(ttl))
                .claim("roles", user.roleList())
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }
}
