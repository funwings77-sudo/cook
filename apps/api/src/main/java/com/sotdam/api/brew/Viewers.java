package com.sotdam.api.brew;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.user.UserRepository;
import org.springframework.stereotype.Component;

/** 성인 인증 확인(술 관련 기능은 성인 인증 사용자만 — 비로그인·미인증은 무알코올만) */
@Component
public class Viewers {
    private final UserRepository users;

    public Viewers(UserRepository users) { this.users = users; }

    public boolean adult(Long userId) {
        return userId != null && users.findById(userId).map(u -> u.isAdultVerified()).orElse(false);
    }

    public void requireAdult(long userId) {
        if (!adult(userId)) throw ApiException.adultRequired();
    }
}
