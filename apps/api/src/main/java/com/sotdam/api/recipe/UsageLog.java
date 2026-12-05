package com.sotdam.api.recipe;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

/** 요금제 한도 측정(예: FREE의 AI 재료 추천 월 3회). */
@Entity
@Table(name = "usage_logs")
@Getter
@Setter
public class UsageLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String usageKey;
    private String ym;
    private Instant occurredAt = Instant.now();

    public interface Repo extends JpaRepository<UsageLog, Long> {
        long countByUserIdAndUsageKeyAndYm(Long userId, String usageKey, String ym);
    }
}
