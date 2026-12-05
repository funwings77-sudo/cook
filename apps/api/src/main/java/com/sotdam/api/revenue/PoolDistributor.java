package com.sotdam.api.revenue;

import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.billing.SubscriptionRecognition;
import com.sotdam.api.common.Allocation;
import com.sotdam.api.course.ClassWatch;
import com.sotdam.api.recipe.EngagementRepository;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 구독 크리에이터 풀 — 사용자 중심(user-centric) 배분.
 *
 *  1) 그달 인식되는 구독 순매출(월간 전액, 연간 1/12)을 구독자별로 구한다.
 *  2) 구독자 u의 풀 기여 = 인식 순매출 × 풀 비율(요금제별). MASTER는 클래스 풀도 따로.
 *  3) u의 기여를 u가 그달 실제로 쓴 크리에이터에게만, u의 참여 점수 비율로 나눈다(검수 레시피 × 배수).
 *  4) 그달 아무것도 쓰지 않은 구독자의 기여는 전체 구독자 점수 비율로 나눈다(플랫폼이 가져가지 않음).
 *     전체 점수도 0이면 플랫폼 보유(retained)로 남긴다.
 * 모든 배분은 최대 잔여법으로 원 단위까지 합이 정확하다. 몰아주기 봇은 자기 구독료 범위 안에서만 영향을 준다.
 */
@Component
public class PoolDistributor {
    public record Result(String ym, long recognizedSupply, long recognizedNet, long subPoolTotal, long classPoolTotal, long retained,
                         Map<Long, Long> subPool, Map<Long, Long> classPool, Map<Long, Long> creatorPoints,
                         int payingSubscribers, int engagedSubscribers) {}

    private final PurchaseRepository purchases;
    private final EngagementRepository engagements;
    private final ClassWatch.Repo watches;
    private final RecipeRepository recipes;

    public PoolDistributor(PurchaseRepository purchases, EngagementRepository engagements, ClassWatch.Repo watches, RecipeRepository recipes) {
        this.purchases = purchases;
        this.engagements = engagements;
        this.watches = watches;
        this.recipes = recipes;
    }

    @Transactional(readOnly = true)
    public Result compute(String ym, RevenuePolicy p) {
        YearMonth m = YearMonth.parse(ym);
        List<String> window = new ArrayList<>();
        for (int i = 0; i < 12; i++) window.add(m.minusMonths(i).toString());

        Map<Long, Long> subContribution = new TreeMap<>();
        Map<Long, Long> classContribution = new TreeMap<>();
        long recognizedSupply = 0, recognizedNet = 0;
        for (Purchase pu : purchases.findByKindAndYmInAndRefundedFalse("SUBSCRIPTION", window)) {
            long net = SubscriptionRecognition.netFor(pu, ym);
            long supply = SubscriptionRecognition.supplyFor(pu, ym);
            if (net == 0 && supply == 0) continue;
            recognizedNet += net;
            recognizedSupply += supply;
            subContribution.merge(pu.getUserId(), MoneyCalculator.pct(net, p.subPool(pu.getPlan())), Long::sum);
            if ("MASTER".equals(pu.getPlan()))
                classContribution.merge(pu.getUserId(), MoneyCalculator.pct(net, p.classPoolRateMaster()), Long::sum);
        }

        // 사용자 → 크리에이터 가중치(검수 배수 반영)
        Map<Long, Boolean> verified = new HashMap<>();
        Map<Long, Map<Long, BigDecimal>> userWeights = new HashMap<>();
        Map<Long, Long> creatorPoints = new TreeMap<>();
        for (Object[] row : engagements.pointsByUserRecipe(ym)) {
            long user = ((Number) row[0]).longValue(), recipe = ((Number) row[1]).longValue(), creator = ((Number) row[2]).longValue();
            long pts = ((Number) row[3]).longValue();
            if (!subContribution.containsKey(user)) continue; // 유료 구독자의 참여만 구독 풀 근거
            boolean v = verified.computeIfAbsent(recipe, id -> recipes.findById(id).map(Recipe::isVerified).orElse(false));
            BigDecimal w = BigDecimal.valueOf(pts).multiply(v ? p.verifiedMultiplier() : BigDecimal.ONE);
            userWeights.computeIfAbsent(user, k -> new LinkedHashMap<>()).merge(creator, w, BigDecimal::add);
            creatorPoints.merge(creator, pts, Long::sum);
        }
        var sub = distribute(subContribution, userWeights);

        Map<Long, Map<Long, BigDecimal>> classWeights = new HashMap<>();
        for (Object[] row : watches.minutesByUserCreator(ym)) {
            long user = ((Number) row[0]).longValue(), creator = ((Number) row[1]).longValue();
            if (!classContribution.containsKey(user)) continue;
            classWeights.computeIfAbsent(user, k -> new LinkedHashMap<>()).merge(creator, BigDecimal.valueOf(((Number) row[2]).longValue()), BigDecimal::add);
        }
        var cls = distribute(classContribution, classWeights);

        long subTotal = subContribution.values().stream().mapToLong(Long::longValue).sum();
        long classTotal = classContribution.values().stream().mapToLong(Long::longValue).sum();
        return new Result(ym, recognizedSupply, recognizedNet, subTotal, classTotal, sub.retained + cls.retained, sub.alloc, cls.alloc,
                creatorPoints, subContribution.size(), userWeights.size());
    }

    private record Dist(Map<Long, Long> alloc, long retained) {}

    private static Dist distribute(Map<Long, Long> contribution, Map<Long, Map<Long, BigDecimal>> weights) {
        Map<Long, Long> alloc = new TreeMap<>();
        long unallocated = 0;
        Map<Long, BigDecimal> global = new TreeMap<>();
        weights.values().forEach(w -> w.forEach((c, v) -> global.merge(c, v, BigDecimal::add)));
        for (var e : contribution.entrySet()) {
            Map<Long, BigDecimal> w = weights.get(e.getKey());
            if (w == null || w.isEmpty()) { unallocated += e.getValue(); continue; }
            Allocation.allocate(e.getValue(), w).forEach((c, v) -> alloc.merge(c, v, Long::sum));
        }
        long retained = 0;
        if (unallocated > 0) {
            if (global.isEmpty()) retained = unallocated;
            else Allocation.allocate(unallocated, global).forEach((c, v) -> alloc.merge(c, v, Long::sum));
        }
        return new Dist(alloc, retained);
    }
}
