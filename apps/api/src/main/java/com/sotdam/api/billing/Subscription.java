package com.sotdam.api.billing;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "subscriptions")
@Getter
@Setter
public class Subscription {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String plan;
    private String billingPeriod;
    private String channel;
    /** NONE TRIAL ACTIVE PAUSED GRACE CANCELED EXPIRED — CANCELED는 기간 끝까지 이용 가능 */
    private String status;
    private Instant currentPeriodEnd;
    private boolean willRenew;
    private Instant pausedUntil;
    private String externalId;
    private String billingKey;
    private String customerKey;
    private int renewalFailures;
    private Instant updatedAt = Instant.now();

    /** 지금 유료 혜택을 받는가 */
    public boolean entitled(Instant now) {
        if (currentPeriodEnd == null || now.isAfter(currentPeriodEnd)) return false;
        return switch (status) {
            case "TRIAL", "ACTIVE", "GRACE", "CANCELED", "PAUSED" -> true; // PAUSED: 남은 기간은 이용, 다음 결제부터 쉼
            default -> false;
        };
    }
}
