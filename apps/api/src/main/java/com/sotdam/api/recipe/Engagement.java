package com.sotdam.api.recipe;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** 참여 이벤트. points는 저장 시점에 상한·부정 방지 규칙을 적용한 기본 점수(검수 배수는 정산 때 적용). */
@Entity
@Table(name = "engagements")
@Getter
@Setter
public class Engagement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private Long recipeId;
    private Long creatorId;
    private String eventType;
    private int points;
    private Integer rating;
    private Integer stepNo;
    private String ym;
    private Instant occurredAt = Instant.now();
}
