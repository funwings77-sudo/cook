package com.sotdam.api.billing;

import com.sotdam.api.recipe.Recipe;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 지금 이 사용자가 무엇을 볼 수 있는가(요금제·단품 구매). */
@Service
@Transactional(readOnly = true)
public class EntitlementService {
    private final SubscriptionRepository subs;
    private final PurchaseRepository purchases;

    public EntitlementService(SubscriptionRepository subs, PurchaseRepository purchases) {
        this.subs = subs;
        this.purchases = purchases;
    }

    public String planOf(Long userId) {
        if (userId == null) return "FREE";
        return subs.findByUserId(userId).filter(s -> s.entitled(Instant.now())).map(Subscription::getPlan).orElse("FREE");
    }

    public PlanCatalog.Limits limits(Long userId) { return PlanCatalog.of(planOf(userId)).limits(); }

    public boolean showsAds(Long userId) { return limits(userId).ads(); }

    /** 레시피 전체 단계를 볼 수 있는가. 작성자 본인은 항상 가능. */
    public boolean canReadFully(Long userId, Recipe r) {
        if (userId != null && userId.equals(r.getCreatorId())) return true;
        if (r.isPublicSource()) return true; // 공개 데이터 · CC BY-SA 레시피는 잠그지 않는다(추가 제한 금지 조항)
        return switch (r.getAccessType()) {
            case "FREE" -> true;
            case "PREMIUM" -> !"FREE".equals(planOf(userId));
            case "PAID" -> userId != null && purchases.existsByUserIdAndKindAndTargetIdAndRefundedFalse(userId, "RECIPE", r.getId());
            default -> false;
        };
    }

    public boolean classIncluded(Long userId) { return limits(userId).classesIncluded(); }
}
