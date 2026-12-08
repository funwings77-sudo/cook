package com.sotdam.api.notify;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "device_tokens")
@Getter
@Setter
public class DeviceToken {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String token;
    private String platform;
    private String provider;
    /** 기기의 화면 언어(ko·en…). 모르면 null = 한국어 */
    private String locale;
    private Instant createdAt = Instant.now();
    private Instant lastSeenAt = Instant.now();
}
