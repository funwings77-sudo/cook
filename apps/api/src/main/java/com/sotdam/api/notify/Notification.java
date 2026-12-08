package com.sotdam.api.notify;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "notifications")
@Getter
@Setter
public class Notification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String type;
    private String title;
    private String body;
    private String link;
    /** 한국어 원문 틀('{who}님이 팔로우해요')과 채울 값(JSON) — 화면 언어로 바꿔 보여 줄 때 쓴다. 없으면 null */
    private String titleKey;
    private String titleParams;
    private String bodyKey;
    private String bodyParams;
    private Instant readAt;
    private boolean pushed;
    private Instant createdAt = Instant.now();
}
