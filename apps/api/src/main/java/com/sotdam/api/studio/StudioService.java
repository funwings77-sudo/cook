package com.sotdam.api.studio;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.EngagementRepository;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.PoolDistributor;
import com.sotdam.api.revenue.RevenuePolicy;
import com.sotdam.api.revenue.SettlementService;
import com.sotdam.api.revenue.Stream;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 크리에이터·사업자 대시보드 집계와 수익 시뮬레이터. */
@Service
public class StudioService {
    /** 시뮬레이터 가정: 구독자 1명이 한 달에 쓰는 평균 참여 점수 */
    public static final long AVG_POINTS_PER_SUBSCRIBER = 150;
    public static final long AVG_TIP_KRW = 3_000;

    private final EarningLineRepository earnings;
    private final PoolDistributor pools;
    private final PolicyService policy;
    private final SettlementService settlement;
    private final EngagementRepository engagements;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final CreatorProfileRepository profiles;
    private final AdRepos.Impressions impressions;
    private final com.sotdam.api.revenue.StatementRepository statements;

    public StudioService(EarningLineRepository earnings, PoolDistributor pools, PolicyService policy, SettlementService settlement,
                         EngagementRepository engagements, RecipeRepository recipes, RecipeMapper mapper, CreatorProfileRepository profiles,
                         AdRepos.Impressions impressions, com.sotdam.api.revenue.StatementRepository statements) {
        this.earnings = earnings;
        this.pools = pools;
        this.policy = policy;
        this.settlement = settlement;
        this.engagements = engagements;
        this.recipes = recipes;
        this.mapper = mapper;
        this.profiles = profiles;
        this.impressions = impressions;
        this.statements = statements;
    }

    /** 마감 전 달은 풀·광고 배분을 '예상치'로 계산해 더한다(마감한 달은 확정 라인만). */
    @Transactional(readOnly = true)
    public Map<String, Long> earningsByStream(long creatorId, String ym) {
        Map<String, Long> by = new LinkedHashMap<>();
        for (EarningLine e : earnings.findByPayeeIdAndYm(creatorId, ym)) by.merge(e.getStream(), e.getAmount(), Long::sum);
        if (!settlement.isClosed(ym)) {
            RevenuePolicy p = policy.current();
            PoolDistributor.Result r = pools.compute(ym, p);
            by.merge(Stream.SUB_POOL.name(), r.subPool().getOrDefault(creatorId, 0L), Long::sum);
            by.merge(Stream.CLASS_POOL.name(), r.classPool().getOrDefault(creatorId, 0L), Long::sum);
            for (Object[] row : impressions.spendByContextCreator(ym))
                if (((Number) row[0]).longValue() == creatorId)
                    by.merge(Stream.AD_SHARE.name(), MoneyCalculator.pct(((Number) row[1]).longValue(), p.adCreatorShare()), Long::sum);
        }
        by.values().removeIf(v -> v == 0);
        return by;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> dashboard(long creatorId, String ym) {
        Months.parse(ym);
        Map<String, Long> by = earningsByStream(creatorId, ym);
        long est = by.values().stream().mapToLong(Long::longValue).sum();
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Object[] row : engagements.countsForCreator(creatorId, ym)) counts.put((String) row[0], ((Number) row[1]).longValue());
        List<Map<String, Object>> top = new ArrayList<>();
        long totalPts = 0;
        List<Object[]> topRows = engagements.topRecipes(creatorId, ym);
        for (Object[] row : topRows) totalPts += ((Number) row[1]).longValue();
        long pool = by.getOrDefault("SUB_POOL", 0L);
        for (Object[] row : topRows.stream().limit(5).toList()) {
            Recipe r = recipes.findById(((Number) row[0]).longValue()).orElse(null);
            if (r == null) continue;
            long pts = ((Number) row[1]).longValue();
            top.add(Map.of("recipe", mapper.card(r, null), "points", pts, "earnings", totalPts == 0 ? 0 : pool * pts / totalPts));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("month", ym);
        out.put("estimatedEarnings", Map.of("amount", est, "currency", "KRW"));
        out.put("byStream", by.entrySet().stream().map(e -> Map.of("stream", e.getKey(), "amount", e.getValue())).toList());
        out.put("followers", profiles.findById(creatorId).map(CreatorProfile::getFollowers).orElse(0));
        out.put("cookCompletes", counts.getOrDefault("COOK_COMPLETE", 0L));
        out.put("qualifiedViews", counts.getOrDefault("QUALIFIED_VIEW", 0L));
        out.put("saves", counts.getOrDefault("SAVE", 0L));
        out.put("topRecipes", top);
        out.put("pendingReview", recipes.countByCreatorIdAndStatus(creatorId, "REVIEW"));
        statements.findByPayeeIdOrderByYmDesc(creatorId).stream().filter(s -> "CLOSED".equals(s.getStatus())).findFirst()
                .ifPresent(s -> out.put("nextPayout", Map.of("date", s.getPayoutDate().toString(), "amount", s.getPayable())));
        return out;
    }

    public record SimInput(long subscribersReached, long cookCompletes, long saves, long qualifiedViews, long adImpressions,
                           long paidSales, long paidPriceKrw, long classSales, long classPriceKrw, long tips) {}

    /**
     * 수익 시뮬레이터(월). 가정을 응답에 그대로 드러낸다.
     *  - 구독 풀: 도달 구독자 × 구독자당 풀(플러스 월간, 앱·웹 반반 결제 가정) × min(1, 구독자당 내 점수 ÷ 평균 150점)
     *  - 단품·클래스: 앱·웹 반반 결제 가정 순매출 × 배분율
     *  - 응원: 건당 평균 3,000원
     */
    @Transactional(readOnly = true)
    public Map<String, Object> simulate(SimInput in, boolean business) {
        RevenuePolicy p = policy.current();
        long plusNet = blendedNet(5_900, p);
        long poolPerSub = MoneyCalculator.pct(plusNet, p.subPool("PLUS"));
        long pts = in.cookCompletes() * p.pointsFor("COOK_COMPLETE") + in.saves() * p.pointsFor("SAVE") + in.qualifiedViews() * p.pointsFor("QUALIFIED_VIEW");
        BigDecimal share = in.subscribersReached() == 0 ? BigDecimal.ZERO
                : BigDecimal.valueOf(pts).divide(BigDecimal.valueOf(in.subscribersReached() * AVG_POINTS_PER_SUBSCRIBER), 6, java.math.RoundingMode.HALF_UP).min(BigDecimal.ONE);
        List<Map<String, Object>> lines = new ArrayList<>();
        add(lines, "SUB_POOL", MoneyCalculator.pct(in.subscribersReached() * poolPerSub, share));
        add(lines, "AD_SHARE", MoneyCalculator.pct(in.adImpressions() * p.cpmKrw() / 1000, p.adCreatorShare()));
        add(lines, "PAID_RECIPE", MoneyCalculator.pct(in.paidSales() * blendedNet(in.paidPriceKrw(), p), p.paidRecipeCreatorShare()));
        add(lines, "CLASS_SALE", MoneyCalculator.pct(in.classSales() * blendedNet(in.classPriceKrw(), p), p.classCreatorShare()));
        add(lines, "TIP", MoneyCalculator.pct(in.tips() * blendedNet(AVG_TIP_KRW, p), p.tipCreatorShare()));
        long gross = lines.stream().mapToLong(l -> (long) l.get("amount")).sum();
        long withholding = business ? 0 : MoneyCalculator.withholding(gross, p.withholdingRate());
        long vat = business ? MoneyCalculator.pct(gross, p.vatRate()) : 0;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("lines", lines);
        out.put("gross", gross);
        out.put("withholding", withholding);
        out.put("vat", vat);
        out.put("net", gross - withholding + vat);
        out.put("assumptions", List.of(
                "구독자 1명의 한 달 평균 참여 점수 " + AVG_POINTS_PER_SUBSCRIBER + "점",
                "앱스토어·웹 결제 반반",
                "플러스 월간 5,900원 기준 구독자당 풀 " + poolPerSub + "원",
                "응원 1건 평균 " + AVG_TIP_KRW + "원"));
        return out;
    }

    private static long blendedNet(long gross, RevenuePolicy p) {
        long app = MoneyCalculator.consumer(gross, "APPLE", p).net();
        long web = MoneyCalculator.consumer(gross, "WEB_PG", p).net();
        return (app + web) / 2;
    }

    private static void add(List<Map<String, Object>> lines, String stream, long amount) {
        if (amount > 0) lines.add(Map.of("stream", stream, "amount", amount));
    }

    // ───────── 레시피 작성 ─────────

    @Transactional
    public Recipe upsert(long creatorId, Long id, RecipeDtos.RecipeInput in) {
        Recipe r = id == null ? new Recipe() : recipes.findById(id).filter(x -> x.getCreatorId() == creatorId && !"PRIVATE".equals(x.getStatus())).orElseThrow(() -> ApiException.notFound("레시피"));
        if (id == null) {
            r.setCreatorId(creatorId);
            r.setStatus("DRAFT");
            r.setSlug("r-" + Long.toString(System.nanoTime(), 36));
        } else if ("REVIEW".equals(r.getStatus())) {
            throw ApiException.conflict("검수 중에는 고칠 수 없어요");
        }
        if (in.title() != null) r.setTitle(in.title().trim());
        if (r.getTitle() == null || r.getTitle().isBlank()) throw ApiException.invalid("레시피 이름을 적어 주세요");
        if (in.summary() != null) r.setSummary(in.summary());
        if (in.country() != null) r.setCountry(in.country().toUpperCase());
        if (r.getCountry() == null) r.setCountry("KR");
        if (in.category() != null) r.setCategory(in.category());
        if (r.getCategory() == null) r.setCategory("COOKING");
        if (in.level() != null) r.setDifficulty(in.level());
        if (r.getDifficulty() == null) r.setDifficulty("EASY");
        if (in.minutes() != null) r.setTotalMinutes(in.minutes());
        if (in.servings() != null) r.setServings(in.servings());
        if (r.getServings() <= 0) r.setServings(2);
        if (in.coverUrl() != null) r.setCoverUrl(in.coverUrl());
        if (in.access() != null) r.setAccessType(in.access());
        if (r.getAccessType() == null) r.setAccessType("FREE");
        if ("PAID".equals(r.getAccessType())) {
            if (in.priceKrw() != null) r.setPriceKrw(in.priceKrw());
            if (!com.sotdam.api.billing.PlanCatalog.isTier(r.getPriceKrw()) || r.getPriceKrw() > 49_000)
                throw ApiException.invalid("단품 가격은 앱스토어 가격 단계(1,900~49,000원) 중에서 골라 주세요");
        } else r.setPriceKrw(null);
        if (in.ingredients() != null) r.setIngredients(new ArrayList<>(in.ingredients()));
        if (in.steps() != null) {
            List<RecipeDtos.Step> steps = new ArrayList<>();
            for (int i = 0; i < in.steps().size(); i++) {
                var s = in.steps().get(i);
                steps.add(new RecipeDtos.Step(i + 1, s.text(), s.needs() == null ? List.of() : s.needs(), s.timerSeconds(), s.timerLabel(),
                        s.safety() == null ? List.of() : s.safety(), s.loopVideoUrl(), null));
            }
            r.setSteps(steps);
        }
        if (in.advanced() != null) r.setAdvanced(in.advanced());
        if (in.nutrition() != null) r.setNutrition(in.nutrition());
        if (in.sources() != null) r.setSources(in.sources());
        // v3: 식단 역할(밥·국·반찬…) — 비우면 저장할 때 재료·제목으로 추정(알레르기·식단·재료비·자동 영양은 재료 사전이 계산)
        if (in.course() != null) r.setCourse(com.sotdam.api.discovery.RecipeDerivation.checkCourse(in.course()));
        // v4(S1): 레시피 도구(선택) — 마켓 주방용품 연결에 쓴다
        if (in.tools() != null) {
            if (in.tools().size() > 15 || in.tools().stream().anyMatch(t -> t != null && t.length() > 30)) throw ApiException.invalid("도구는 15개, 한 개 30자까지예요");
            r.toolList(in.tools());
        }
        boolean alcohol = r.getSteps().stream().anyMatch(s -> s.safety().contains("ALCOHOL"));
        r.setAdultOnly(Boolean.TRUE.equals(in.adultOnly()) || alcohol);
        if ("REJECTED".equals(r.getStatus()) || "PUBLISHED".equals(r.getStatus())) r.setStatus("DRAFT"); // 고치면 다시 검수
        return recipes.save(r);
    }

    @Transactional
    public Recipe submit(long creatorId, long id) {
        // PRIVATE(가져온 개인 레시피)는 공개 검수로 보낼 수 없다
        Recipe r = recipes.findById(id).filter(x -> x.getCreatorId() == creatorId && !"PRIVATE".equals(x.getStatus())).orElseThrow(() -> ApiException.notFound("레시피"));
        if (r.getSteps().isEmpty() || r.getIngredients().isEmpty()) throw ApiException.invalid("재료와 순서를 한 개 이상 적어 주세요");
        com.sotdam.api.recipe.SafetyChecker.enforce(r);
        r.setStatus("REVIEW");
        r.setPledgedAt(java.time.Instant.now()); // 제출 = 독창성 서약 동의(약관)
        return r;
    }

    public static String currentOr(String ym) { return ym == null || ym.isBlank() ? Months.currentYm() : ym; }
    public static String prevYm() { return YearMonth.now(Months.KST).minusMonths(1).toString(); }
}
