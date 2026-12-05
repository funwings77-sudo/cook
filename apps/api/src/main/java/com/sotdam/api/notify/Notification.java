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
    private Instant readAt;
    private boolean pushed;
    private Instant createdAt = Instant.now();
}
