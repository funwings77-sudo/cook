package com.sotdam.api.user.oauth;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** 사용자에 이어진 SNS 계정 하나(카카오 · 네이버 · 구글 · LINE). */
@Entity
@Table(name = "social_accounts")
@Getter
@Setter
public class SocialAccount {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String provider;
    private String providerUserId;
    private String email;
    private Instant createdAt = Instant.now();
}
