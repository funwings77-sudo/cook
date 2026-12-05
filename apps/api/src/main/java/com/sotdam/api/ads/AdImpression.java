package com.sotdam.api.ads;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "ad_impressions")
@Getter
@Setter
public class AdImpression {
    @Id
    private String id;
    private Long campaignId;
    private Long userId;
    private String deviceKey;
    private Long contextRecipeId;
    private Long contextCreatorId;
    /** 이 노출로 발생한 과금 합(노출+클릭+요리 완료), 원(공급가) */
    private long cost;
    private boolean clicked;
    private boolean converted;
    private Instant servedAt = Instant.now();
    private LocalDate servedDate;
    private String ym;
    /** v3: 클릭 시각·클릭한 사용자(캠페인 리포트의 클릭 후 7일 구매 기여) */
    private Instant clickedAt;
    private Long clickUserId;
}
