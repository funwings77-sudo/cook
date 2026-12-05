package com.sotdam.api.partner;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * /partner/v1/** 전용: JWT 대신 X-Api-Key로 인증하고, 계정·달 단위 한도(FREE 1,000 · PRO 100,000)를 넘으면 429 RATE_LIMITED.
 * 호출은 키·날짜별로 기록하고, 모든 응답에 출처 표시 헤더를 붙인다(데이터 이용 조건: 출처 표시 의무).
 * SecurityConfig는 이 경로를 permitAll로 두고, 이 필터가 Spring Security보다 먼저 돈다.
 */
public class PartnerApiKeyFilter extends OncePerRequestFilter {
    public static final String ATTR = "sotdam.partner";
    public static final String ATTRIBUTION = "Data by SOTDAM (https://sotdam.kr) - attribution required";

    private final ApiKeyService keys;

    public PartnerApiKeyFilter(ApiKeyService keys) { this.keys = keys; }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        res.setHeader("X-Attribution", ATTRIBUTION);
        String raw = req.getHeader("X-Api-Key");
        if (raw == null || raw.isBlank()) { error(res, 401, "API_KEY_REQUIRED", "X-Api-Key 헤더가 필요해요"); return; }
        var m = keys.meter(raw).orElse(null);
        if (m == null) { error(res, 401, "INVALID_API_KEY", "올바르지 않거나 폐기된 API 키예요"); return; }
        res.setHeader("X-Api-Plan", m.plan());
        res.setHeader("X-RateLimit-Limit", String.valueOf(m.limit()));
        res.setHeader("X-RateLimit-Remaining", String.valueOf(Math.max(0, m.limit() - m.used())));
        if (!m.allowed()) {
            error(res, 429, "RATE_LIMITED", "이번 달 호출 한도(" + m.limit() + "회)를 다 썼어요" + ("FREE".equals(m.plan()) ? ". PRO로 올리면 월 100,000회예요" : ""));
            return;
        }
        req.setAttribute(ATTR, m);
        chain.doFilter(req, res);
    }

    private static void error(HttpServletResponse res, int status, String code, String message) throws IOException {
        res.setStatus(status);
        res.setCharacterEncoding("UTF-8");
        res.setContentType("application/json;charset=UTF-8");
        res.getWriter().write("{\"code\":\"" + code + "\",\"message\":\"" + message.replace("\"", "'") + "\"}");
    }

    @Configuration
    public static class Registration {
        @Bean
        FilterRegistrationBean<PartnerApiKeyFilter> partnerApiKeyFilter(ApiKeyService keys) {
            FilterRegistrationBean<PartnerApiKeyFilter> r = new FilterRegistrationBean<>(new PartnerApiKeyFilter(keys));
            r.addUrlPatterns("/partner/v1/*");
            r.setOrder(-200); // Spring Security 필터 체인(-100)보다 먼저
            r.setName("partnerApiKeyFilter");
            return r;
        }
    }
}
