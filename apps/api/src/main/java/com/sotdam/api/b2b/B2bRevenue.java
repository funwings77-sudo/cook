package com.sotdam.api.b2b;

import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.common.Allocation;
import com.sotdam.api.common.Months;
import com.sotdam.api.jobs.Job;
import com.sotdam.api.partner.ApiKey;
import com.sotdam.api.partner.ApiKeyService;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.Stream;
import com.sotdam.api.team.Team;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 월 마감(SettlementService.close가 정산서 직전에 부른다) — v3 B2B 매출.
 *  ① 팀 이용권: 결제 월부터 n개월 동안 공급가를 1/n씩 DEFERRED_REVENUE:TEAM_SEATS → REVENUE:TEAM_SEATS 로 인식.
 *     그달 인식 공급가의 50%를 TEAM_POOL로, 그 팀 팀원들의 그달 시청 분 비율대로 클래스 크리에이터에게(시청 0이면 플랫폼 보유).
 *  ② 데이터 API PRO: 그달 결제 공급가의 50%를 DATA_API로, 그달 API가 내보낸 레시피 수 비율대로 동의 크리에이터에게
 *     (호출 0이면 동의 크리에이터의 공개 레시피 수 비율, 그것도 0이면 플랫폼 보유).
 *  배분은 최대 잔여법(원 단위까지 합 일치), 분개는 차) CREATOR_COST:{스트림} / 대) CREATOR_PAYABLE:{id}.
 */
@Service
public class B2bRevenue {
    public record B2bSummary(String month, long hiringKrw, long teamSeatsKrw, long apiKrw, long activeTeams, long openJobs, long apiCalls) {}

    private final PurchaseRepository purchases;
    private final LedgerService ledger;
    private final EarningLineRepository earnings;
    private final Team.Repo teams;
    private final Team.Watches watches;
    private final ApiKey.RecipeServes serves;
    private final CreatorProfileRepository profiles;
    private final RecipeRepository recipes;
    private final Job.Repo jobs;
    private final ApiKeyService apiKeys;

    public B2bRevenue(PurchaseRepository purchases, LedgerService ledger, EarningLineRepository earnings, Team.Repo teams, Team.Watches watches,
                      ApiKey.RecipeServes serves, CreatorProfileRepository profiles, RecipeRepository recipes, Job.Repo jobs, ApiKeyService apiKeys) {
        this.purchases = purchases;
        this.ledger = ledger;
        this.earnings = earnings;
        this.teams = teams;
        this.watches = watches;
        this.serves = serves;
        this.profiles = profiles;
        this.recipes = recipes;
        this.jobs = jobs;
        this.apiKeys = apiKeys;
    }

    @Transactional
    public Map<String, Object> close(String ym) {
        Map<String, Object> summary = new LinkedHashMap<>();
        YearMonth m = YearMonth.parse(ym);
        List<String> window = new ArrayList<>();
        for (int i = 0; i < 12; i++) window.add(m.minusMonths(i).toString());

        // ① 팀 이용권 인식 + TEAM_POOL
        long teamRecognized = 0, teamPool = 0, teamRetained = 0;
        Map<Long, Long> teamShare = new TreeMap<>();
        for (Purchase pu : purchases.findByKindAndYmInAndRefundedFalse("TEAM_SEATS", window)) {
            long supply = B2bCheckout.supplyPortion(pu, ym);
            if (supply == 0) continue;
            ledger.txn("CLOSE:" + ym + ":TEAM:" + pu.getId(), ym + " 팀 이용권 매출 인식")
                    .debit("DEFERRED_REVENUE:TEAM_SEATS", supply)
                    .credit("REVENUE:TEAM_SEATS", supply).post();
            teamRecognized += supply;
            long pool = MoneyCalculator.pct(supply, B2b.TEAM_POOL_SHARE);
            teamPool += pool;
            Map<Long, BigDecimal> weights = new LinkedHashMap<>();
            if (pu.getTargetId() != null)
                for (Object[] row : watches.minutesByCreator(pu.getTargetId(), ym))
                    weights.merge(((Number) row[0]).longValue(), BigDecimal.valueOf(((Number) row[1]).longValue()), BigDecimal::add);
            Map<Long, Long> alloc = Allocation.allocate(pool, weights);
            if (alloc.isEmpty()) teamRetained += pool;
            alloc.forEach((c, v) -> teamShare.merge(c, v, Long::sum));
        }
        accrue(ym, Stream.TEAM_POOL, teamShare, "CLOSE:" + ym + ":TEAM_POOL", "팀 이용권 클래스 풀 · 팀원 시청 분 비율");
        summary.put("teamSeatsRecognizedSupply", teamRecognized);
        summary.put("teamPool", teamPool);
        summary.put("teamPoolRetained", teamRetained);

        // ② 데이터 API PRO → DATA_API
        long apiSupply = purchases.findByKindAndYmAndRefundedFalse("API_PLAN", ym).stream().mapToLong(x -> x.getGross() - x.getVat()).sum();
        long apiPool = MoneyCalculator.pct(apiSupply, B2b.DATA_API_SHARE);
        Set<Long> optedIn = profiles.findByDataLicenseOptInTrue().stream().map(CreatorProfile::getUserId).collect(Collectors.toSet());
        Map<Long, BigDecimal> weights = new TreeMap<>();
        for (ApiKey.RecipeServe s : serves.findByYm(ym))
            if (optedIn.contains(s.getCreatorId()) && s.getRecipes() > 0) weights.put(s.getCreatorId(), BigDecimal.valueOf(s.getRecipes()));
        String basis = "API가 내보낸 레시피 수";
        if (weights.isEmpty()) {
            basis = "동의 레시피 수(이번 달 레시피 호출 없음)";
            for (Long c : new java.util.TreeSet<>(optedIn)) {
                long n = recipes.countByCreatorIdAndStatus(c, "PUBLISHED");
                if (n > 0) weights.put(c, BigDecimal.valueOf(n));
            }
        }
        Map<Long, Long> apiShare = Allocation.allocate(apiPool, weights);
        accrue(ym, Stream.DATA_API, apiShare, "CLOSE:" + ym + ":DATA_API", "데이터 API 매출 배분 · " + basis);
        summary.put("apiPlanSupply", apiSupply);
        summary.put("dataApiPool", apiPool);
        summary.put("dataApiRetained", apiShare.isEmpty() ? apiPool : 0);
        return summary;
    }

    private void accrue(String ym, Stream stream, Map<Long, Long> amounts, String ref, String desc) {
        long total = amounts.values().stream().mapToLong(Long::longValue).sum();
        if (total == 0) return;
        var t = ledger.txn(ref, ym + " " + stream + " 배분").debit("CREATOR_COST:" + stream, total);
        for (var e : amounts.entrySet()) {
            if (e.getValue() == 0) continue;
            t.credit("CREATOR_PAYABLE:" + e.getKey(), e.getValue());
            earnings.save(new EarningLine(e.getKey(), ym, stream, e.getValue(), false, ref, desc));
        }
        t.post();
    }

    /** GET /master/b2b — 그달 B2B 결제액(부가세 포함, 환불 제외)과 현황 */
    @Transactional(readOnly = true)
    public B2bSummary summary(String ym) {
        long hiring = 0, team = 0, api = 0;
        for (Purchase pu : purchases.findByYm(ym)) {
            if (pu.isRefunded()) continue;
            switch (pu.getKind()) {
                case "JOB_POST", "HIRING_PLAN" -> hiring += pu.getGross();
                case "TEAM_SEATS" -> team += pu.getGross();
                case "API_PLAN" -> api += pu.getGross();
                default -> {}
            }
        }
        return new B2bSummary(ym, hiring, team, api, teams.countActive(java.time.Instant.now()), jobs.countByStatus("OPEN"), apiKeys.totalCalls(ym));
    }

    public static String month(String m) { return m == null || m.isBlank() ? Months.currentYm() : Months.parse(m).toString(); }
}
