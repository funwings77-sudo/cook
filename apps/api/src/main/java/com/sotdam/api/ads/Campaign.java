package com.sotdam.api.ads;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

/**
 * 브랜드 솔루션 캠페인. 단가는 정책의 고정 단가(공급가, VAT 별도)를 쓴다 — 입찰 경쟁 대신 투명한 가격.
 * FLAT = 타이업(크리에이터와 함께 만드는 스폰서 레시피), tieupCreatorId가 수행 크리에이터.
 */
@Entity
@Table(name = "campaigns")
@Getter
@Setter
public class Campaign {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long advertiserId;
    private String name;
    private String placement;     // FEED | RECIPE_INGREDIENT | SEARCH_TOP
    private String billingModel;  // CPM | CPC | CPCOOK | FLAT
    private long dailyBudget;
    private long totalBudget;
    private LocalDate startDate;
    private LocalDate endDate;
    private String title;
    private String imageUrl;
    private Long landingRecipeId;
    private Long landingProductId;
    private String targetCategory;
    private Long tieupCreatorId;
    private String status;        // PENDING | ACTIVE | PAUSED | REJECTED | ENDED
    private long spent;
    private long impressions;
    private long clicks;
    private long cooks;
    private Instant createdAt = Instant.now();
}
