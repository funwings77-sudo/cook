package com.sotdam.api.ads;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.EngagementService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.RevenuePolicy;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 광고 서빙 — 사용자 신뢰를 지키는 규칙이 매출보다 먼저다.
 *  1) FREE·비로그인에게만, 요리 모드에는 서빙 API 자체가 없음
 *  2) 캠페인당 기기·하루 노출 상한(frequency cap)
 *  3) 일 예산 페이싱: 하루 경과 비율 × 일 예산 × 1.2 를 넘으면 잠시 쉼(오전에 예산 소진 방지)
 *  4) 기대 노출당 수익(eCPM) 순: CPM 그대로, CPC = 단가 × 예상 CTR, CPCOOK = 단가 × 예상 요리 전환율, FLAT(타이업) 우선
 *  과금: CPM은 노출 시 단가/1000, CPC는 클릭 1회, CPCOOK은 노출·클릭 후 24시간 안 요리 완료 1회
 */
@Service
public class AdService {
    static final double EST_CTR = 0.01;
    static final double EST_COOK_RATE = 0.005;
    static final Duration COOK_WINDOW = Duration.ofHours(24);

    public record AdSlot(String kind, String impressionId, long campaignId, String advertiser, String title, String imageUrl,
                         Long landingRecipeId, Long landingProductId, String label) {}

    private final AdRepos.Campaigns campaigns;
    private final AdRepos.Impressions impressions;
    private final PolicyService policy;
    private final EntitlementService entitlements;
    private final RecipeRepository recipes;
    private final com.sotdam.api.user.UserRepository users;

    public AdService(AdRepos.Campaigns campaigns, AdRepos.Impressions impressions, PolicyService policy, EntitlementService entitlements,
                     RecipeRepository recipes, com.sotdam.api.user.UserRepository users) {
        this.campaigns = campaigns;
        this.impressions = impressions;
        this.policy = policy;
        this.entitlements = entitlements;
        this.recipes = recipes;
        this.users = users;
    }

    @Transactional
    public Optional<AdSlot> serve(String placement, Long recipeId, Long userId, String deviceKey) {
        if (!entitlements.showsAds(userId)) return Optional.empty();
        RevenuePolicy p = policy.current();
        LocalDate today = Months.today();
        Recipe ctx = recipeId == null ? null : recipes.findById(recipeId).orElse(null);
        String key = userId != null ? "u" + userId : (deviceKey == null || deviceKey.isBlank() ? "anon" : "d" + deviceKey);
        ZonedDateTime now = Months.nowKst();
        double dayFraction = (now.toLocalTime().toSecondOfDay() + 1) / 86_400.0;

        Optional<Campaign> pick = campaigns.findByStatusAndPlacement("ACTIVE", placement).stream()
                .filter(c -> !today.isBefore(c.getStartDate()) && !today.isAfter(c.getEndDate()))
                .filter(c -> c.getSpent() < c.getTotalBudget())
                .filter(c -> ctx == null || c.getTargetCategory() == null || c.getTargetCategory().equals(ctx.getCategory()))
                // v4(S1) 문맥 타기팅: 조건이 있는 캠페인은 맞는 레시피 화면에서만(레시피 문맥이 없는 화면은 그대로)
                .filter(c -> ctx == null || c.targeting() == null || c.targeting().matches(ctx))
                .filter(c -> ctx == null || !ctx.isAdultOnly())
                .filter(c -> "anon".equals(key) || impressions.countByDeviceKeyAndServedDateAndCampaignId(key, today, c.getId()) < p.adFrequencyCapPerDay())
                .filter(c -> "FLAT".equals(c.getBillingModel()) || impressions.spentOn(c.getId(), today) < Math.min(c.getDailyBudget(), c.getDailyBudget() * dayFraction * 1.2 + p.cpcookKrw()))
                .max(Comparator.<Campaign>comparingInt(c -> ctx != null && c.targeting() != null && c.targeting().matches(ctx) ? 1 : 0) // 맞는 타기팅 우선
                        .thenComparingDouble(c -> ecpm(c, p)));
        if (pick.isEmpty()) return Optional.empty();
        Campaign c = pick.get();

        AdImpression imp = new AdImpression();
        imp.setId(UUID.randomUUID().toString());
        imp.setCampaignId(c.getId());
        imp.setUserId(userId);
        imp.setDeviceKey(key);
        imp.setServedDate(today);
        imp.setYm(Months.ym(imp.getServedAt()));
        if (ctx != null) { // v6 공개 레시피 화면 광고는 크리에이터 몫 배분 없음(시스템 계정)
            imp.setContextRecipeId(ctx.getId());
            if (!ctx.isPublicSource()) imp.setContextCreatorId(ctx.getCreatorId());
        }
        if ("CPM".equals(c.getBillingModel())) charge(c, imp, p.cpmKrw() / 1000);
        c.setImpressions(c.getImpressions() + 1);
        impressions.save(imp);
        String advertiser = users.findById(c.getAdvertiserId()).map(u -> u.getDisplayName()).orElse("광고주");
        return Optional.of(new AdSlot("AD", imp.getId(), c.getId(), advertiser, c.getTitle(), c.getImageUrl(), c.getLandingRecipeId(), c.getLandingProductId(), "광고"));
    }

    @Transactional
    public void click(String impressionId) {
        AdImpression imp = impressions.findById(impressionId).orElseThrow(() -> ApiException.notFound("광고"));
        if (imp.isClicked()) return; // 같은 노출의 중복 클릭은 과금하지 않음
        imp.setClicked(true);
        imp.setClickedAt(Instant.now());
        imp.setClickUserId(com.sotdam.api.security.CurrentUser.idOptional().orElse(imp.getUserId()));
        Campaign c = campaigns.findById(imp.getCampaignId()).orElseThrow();
        c.setClicks(c.getClicks() + 1);
        if ("CPC".equals(c.getBillingModel())) charge(c, imp, policy.current().cpcKrw());
    }

    /** 요리 완료 → CPCOOK 전환 판정(24시간 안 노출, 같은 사용자, 랜딩 레시피 일치, 전환은 노출당 1회) */
    @EventListener
    @Transactional
    public void onCookCompleted(EngagementService.CookCompleted e) {
        List<Campaign> cs = campaigns.findByStatusAndBillingModelAndLandingRecipeId("ACTIVE", "CPCOOK", e.recipeId());
        if (cs.isEmpty()) return;
        var imps = impressions.findByUserIdAndConvertedFalseAndServedAtAfterAndCampaignIdIn(e.userId(), e.at().minus(COOK_WINDOW), cs.stream().map(Campaign::getId).toList());
        imps.stream().findFirst().ifPresent(imp -> {
            Campaign c = cs.stream().filter(x -> x.getId().equals(imp.getCampaignId())).findFirst().orElseThrow();
            imp.setConverted(true);
            c.setCooks(c.getCooks() + 1);
            charge(c, imp, policy.current().cpcookKrw());
        });
    }

    private void charge(Campaign c, AdImpression imp, long amount) {
        long allowed = Math.max(0, Math.min(amount, c.getTotalBudget() - c.getSpent()));
        imp.setCost(imp.getCost() + allowed);
        c.setSpent(c.getSpent() + allowed);
        if (c.getSpent() >= c.getTotalBudget()) c.setStatus("ENDED");
    }

    static double ecpm(Campaign c, RevenuePolicy p) {
        return switch (c.getBillingModel()) {
            case "FLAT" -> Double.MAX_VALUE;
            case "CPC" -> p.cpcKrw() * EST_CTR * 1000;
            case "CPCOOK" -> p.cpcookKrw() * EST_COOK_RATE * 1000;
            default -> p.cpmKrw();
        };
    }
}
