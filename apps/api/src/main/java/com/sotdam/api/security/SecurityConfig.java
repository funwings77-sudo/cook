package com.sotdam.api.security;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(c -> c.disable()) // 순수 Bearer 토큰 API(쿠키 세션 없음)
            .cors(c -> {})
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                // 운영: 살아 있는지(누구나 {"ok":true}) · DB 백업(서버 안 + 토큰 — OpsController 가 직접 확인, nginx 는 /internal 을 넘기지 않는다)
                .requestMatchers(HttpMethod.GET, "/api/v1/health").permitAll()
                .requestMatchers(HttpMethod.POST, "/internal/backup").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/auth/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/auth/oauth/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/billing/webhooks/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/home", "/api/v1/recipes", "/api/v1/recipes/*",
                        "/api/v1/billing/plans", "/api/v1/classes", "/api/v1/classes/*", "/api/v1/experiences",
                        "/api/v1/experiences/*", "/api/v1/products", "/api/v1/ads/serve").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/ads/*/click").permitAll()
                // 찾기 기록(인기 검색어·많이 찾는 레시피) — 비로그인도 가명 열쇠로
                .requestMatchers(HttpMethod.POST, "/api/v1/search/log").permitAll()
                // 결제 페이지(앱의 인앱 브라우저 포함)는 로그인 대신 결제 토큰(t)으로도 접근 — 서비스에서 소유자/토큰을 확인
                .requestMatchers(HttpMethod.GET, "/api/v1/payments/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/payments/confirm", "/api/v1/payments/billing/confirm", "/api/v1/payments/*/fail").permitAll()
                .requestMatchers(HttpMethod.GET, "/seed/*", "/seed/public/**", "/api/v1/credits/images", "/api/v1/credits/recipes", "/files/*", "/api/v1/billing/store-products", "/api/v1/recipes/suggest", "/api/v1/recipes/*/similar", "/api/v1/search/autocomplete", "/api/v1/search/trending",
                        "/api/v1/classes/*/lessons", "/api/v1/classes/*/lessons/*/play").permitAll()
                // v3 공개 조회(로그인 선택 — 로그인하면 likedByMe·following 등이 채워짐)
                .requestMatchers(HttpMethod.GET, "/api/v1/recipes/ranking", "/api/v1/recipes/*/cooks", "/api/v1/ingredients", "/api/v1/ingredients/*",
                        "/api/v1/ingredients/*/products", "/api/v1/seasonal", "/api/v1/guides", "/api/v1/guides/*", "/api/v1/shorts",
                        "/api/v1/community/threads", "/api/v1/community/threads/*", "/api/v1/creators/*", "/api/v1/jobs", "/api/v1/jobs/*",
                        "/api/v1/certificates/*", "/api/v1/food-products", "/api/v1/food-products/*", "/api/v1/ingredients/*/packaged").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/ingredients/analyze").permitAll()
                // v5 지금 만들 수 있는 요리: 정밀 분석·재료 알아보기(로그인 선택 — 로그인하면 저장된 냉장고·재고도 합친다)
                .requestMatchers(HttpMethod.POST, "/api/v1/pantry/cookable", "/api/v1/pantry/recognize").permitAll()
                // v4 공개 조회
                // S2 발효·양조: 페어링·스타일·양조 레시피 라이브러리(로그인 선택), 기기 측정값(토큰 인증)
                .requestMatchers(HttpMethod.GET, "/api/v1/drinks", "/api/v1/drinks/*", "/api/v1/drinks/*/pairings", "/api/v1/recipes/*/pairings",
                        "/api/v1/ferment-styles", "/api/v1/brew-recipes", "/api/v1/brew-recipes/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/device/readings").permitAll()
                // S1 커머스·마케팅: 라이브·판촉 쿠폰·체험단·상품 리뷰·바코드·매거진·레시피 도구·지역(로그인 선택)
                .requestMatchers(HttpMethod.GET, "/api/v1/lives", "/api/v1/lives/*", "/api/v1/promotions", "/api/v1/tester-campaigns",
                        "/api/v1/tester-campaigns/*", "/api/v1/products/*", "/api/v1/products/*/reviews", "/api/v1/products/barcode/*", "/api/v1/magazine",
                        "/api/v1/magazine/*", "/api/v1/recipes/*/tools", "/api/v1/recipes/regions", "/api/v1/recipes/countries", "/api/v1/recipes/themes", "/api/v1/recipes/*/guides", "/api/v1/recipes/*/text").permitAll()
                // 오늘의 한 솥(로그인 없이 · 판정은 서버) · 우리 동네 재료로 바꾸기
                .requestMatchers(HttpMethod.GET, "/api/v1/puzzles/today", "/api/v1/puzzles/past", "/api/v1/puzzles/extras", "/api/v1/puzzles/talk", "/api/v1/puzzles/scramble", "/api/v1/community/photos", "/api/v1/recipes/*/swaps",
                        "/api/v1/old-books", "/api/v1/old-books/*", "/api/v1/recipes/*/old-measures",
                        "/api/v1/world-map", "/api/v1/world-map/*", "/api/v1/world-map/*/recipes",
                        "/api/v1/play/today", "/api/v1/play/dishes", "/api/v1/play/record").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/puzzles/today/hint", "/api/v1/puzzles/today/guess", "/api/v1/puzzles/today/open", "/api/v1/puzzles/scramble/*",
                        "/api/v1/play/*/results", "/api/v1/play/events", "/api/v1/play/contents/*/reports").permitAll()
                // 데이터 API: JWT 대신 X-Api-Key(PartnerApiKeyFilter가 확인)
                .requestMatchers("/partner/v1/**").permitAll()
                .requestMatchers("/api/v1/studio/**").hasAnyRole("CREATOR", "BUSINESS")
                .requestMatchers("/api/v1/master/policy").hasRole("SUPER_MASTER")
                .requestMatchers("/api/v1/master/**").hasAnyRole("ADMIN", "SUPER_MASTER")
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o
                .bearerTokenResolver(bearerTokenResolver())
                .jwt(j -> j.jwtAuthenticationConverter(jwtAuthConverter())));
        return http.build();
    }

    /** 결제 웹훅은 Authorization: Bearer {공유 비밀}을 쓰므로 JWT로 해석하지 않는다(컨트롤러가 비밀을 직접 확인) */
    private org.springframework.security.oauth2.server.resource.web.BearerTokenResolver bearerTokenResolver() {
        var d = new org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver();
        return req -> req.getRequestURI().startsWith("/api/v1/billing/webhooks/") ? null : d.resolve(req);
    }

    private JwtAuthenticationConverter jwtAuthConverter() {
        JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
        roles.setAuthoritiesClaimName("roles");
        roles.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter c = new JwtAuthenticationConverter();
        c.setJwtGrantedAuthoritiesConverter(roles);
        return c;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${sotdam.cors.origins}") List<String> origins) {
        CorsConfiguration c = new CorsConfiguration();
        c.setAllowedOrigins(origins);
        c.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Device-Id"));
        c.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        src.registerCorsConfiguration("/**", c);
        return src;
    }
}
