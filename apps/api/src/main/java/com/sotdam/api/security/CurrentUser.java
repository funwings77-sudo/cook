package com.sotdam.api.security;

import com.sotdam.api.common.ApiException;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** 현재 요청의 사용자 id. 공개 API에서는 비로그인일 수 있다. */
public final class CurrentUser {
    private CurrentUser() {}

    public static Optional<Long> idOptional() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a instanceof JwtAuthenticationToken t) return Optional.of(Long.parseLong(t.getToken().getSubject()));
        return Optional.empty();
    }

    public static long id() { return idOptional().orElseThrow(ApiException::unauthorized); }

    public static boolean hasRole(String role) {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a != null && a.getAuthorities().stream().anyMatch(g -> g.getAuthority().equals("ROLE_" + role));
    }
}
