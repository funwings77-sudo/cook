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
    private Instant createdAt = Instant.now();
    private Instant lastSeenAt = Instant.now();
}
