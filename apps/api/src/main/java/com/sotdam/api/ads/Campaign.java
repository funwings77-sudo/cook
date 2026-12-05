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
    /** v4(S1) 문맥 타기팅(JSON) — 비면 전체 */
    private String targetingJson;

    /** 재료(재료 사전 slug)·나라·지역 중 하나라도 맞는 레시피 화면에서 우선 노출 */
    public record Targeting(java.util.List<String> ingredientSlugs, java.util.List<String> countries, java.util.List<String> regions) {
        public boolean empty() { return isEmpty(ingredientSlugs) && isEmpty(countries) && isEmpty(regions); }
        private static boolean isEmpty(java.util.List<String> l) { return l == null || l.isEmpty(); }

        public static Targeting clean(Targeting t) {
            if (t == null) return null;
            Targeting c = new Targeting(norm(t.ingredientSlugs(), false), norm(t.countries(), true), norm(t.regions(), false));
            if (c.ingredientSlugs().size() + c.countries().size() + c.regions().size() > 30)
                throw com.sotdam.api.common.ApiException.invalid("타기팅 조건은 모두 30개까지예요");
            return c.empty() ? null : c;
        }

        private static java.util.List<String> norm(java.util.List<String> l, boolean upper) {
            return l == null ? java.util.List.of() : l.stream().filter(x -> x != null && !x.isBlank()).map(String::trim)
                    .map(x -> upper ? x.toUpperCase(java.util.Locale.ROOT) : x).filter(x -> x.length() <= 40).distinct().toList();
        }

        public boolean matches(com.sotdam.api.recipe.Recipe r) {
            if (r == null) return false;
            if (ingredientSlugs != null && r.getIngredientSlugs() != null && ingredientSlugs.stream().anyMatch(s -> r.getIngredientSlugs().contains("|" + s + "|"))) return true;
            if (countries != null && r.getCountry() != null && countries.contains(r.getCountry().toUpperCase(java.util.Locale.ROOT))) return true;
            return regions != null && r.getRegion() != null && regions.contains(r.getRegion());
        }
    }

    public Targeting targeting() { return targetingJson == null ? null : com.sotdam.api.common.Json.read(targetingJson, Targeting.class); }
    public void targeting(Targeting t) { this.targetingJson = t == null || t.empty() ? null : com.sotdam.api.common.Json.write(t); }
}
