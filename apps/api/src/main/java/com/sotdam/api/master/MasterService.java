package com.sotdam.api.master;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.billing.SubscriptionRepository;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.ShopOrder;
import com.sotdam.api.experience.Experience;
import com.sotdam.api.experience.ExperienceService;
import com.sotdam.api.recipe.EngagementRepository;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.PoolDistributor;
import com.sotdam.api.revenue.RevenuePolicy;
import com.sotdam.api.revenue.SettlementService;
import com.sotdam.api.revenue.StatementRepository;
import com.sotdam.api.revenue.Stream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 슈퍼 마스터 대시보드 — 스트림별 총거래액(VAT 포함)과 플랫폼 순수익(VAT·채널 수수료·크리에이터 몫 차감 후).
 * 마감 전 달은 풀·광고 배분을 예상치로 계산한다.
 */
@Service
public class MasterService {
    private final PurchaseRepository purchases;
    private final CommerceRepos.Orders orders;
    private final ExperienceService.Bookings bookings;
    private final AdRepos.Impressions impressions;
    private final AdRepos.Campaigns campaigns;
    private final EarningLineRepository earnings;
    private final PoolDistributor pools;
    private final PolicyService policy;
    private final SettlementService settlement;
    private final SubscriptionRepository subs;
    private final EngagementRepository engagements;
    private final RecipeRepository recipes;
    private final StatementRepository statements;

    public MasterService(PurchaseRepository purchases, CommerceRepos.Orders orders, ExperienceService.Bookings bookings, AdRepos.Impressions impressions,
                         AdRepos.Campaigns campaigns, EarningLineRepository earnings, PoolDistributor pools, PolicyService policy,
                         SettlementService settlement, SubscriptionRepository subs, EngagementRepository engagements, RecipeRepository recipes,
                         StatementRepository statements) {
        this.purchases = purchases;
        this.orders = orders;
        this.bookings = bookings;
        this.impressions = impressions;
        this.campaigns = campaigns;
        this.earnings = earnings;
        this.pools = pools;
        this.policy = policy;
        this.settlement = settlement;
        this.subs = subs;
        this.engagements = engagements;
        this.recipes = recipes;
        this.statements = statements;
    }

    private static final class Row { long gross, platformNet; }

    @Transactional(readOnly = true)
    public Map<String, Object> dashboard(String ym) {
        RevenuePolicy p = policy.current();
        Map<String, Row> by = new LinkedHashMap<>();
        java.util.function.Function<String, Row> row = k -> by.computeIfAbsent(k, x -> new Row());

        // 구독: 총거래액은 그달 결제액, 순수익은 그달 인식 순매출 − 풀 배분
        PoolDistributor.Result pool = pools.compute(ym, p);
        for (Purchase pu : purchases.findByYm(ym)) {
            if (pu.isRefunded()) continue;
            switch (pu.getKind()) {
                case "SUBSCRIPTION" -> row.apply("SUBSCRIPTION").gross += pu.getGross();
                case "PARTNER_PRO", "DATA_API" -> { Row r = row.apply(pu.getKind()); r.gross += pu.getGross(); r.platformNet += pu.getNet(); }
                default -> { Row r = row.apply(pu.getKind()); r.gross += pu.getGross(); r.platformNet += pu.getNet(); }
            }
        }
        row.apply("SUBSCRIPTION").platformNet += pool.recognizedNet() - pool.subPoolTotal() - pool.classPoolTotal() + pool.retained();

        // 즉시 확정 크리에이터 몫 차감(단품·클래스·응원)
        Map<String, String> streamToKind = Map.of("PAID_RECIPE", "RECIPE", "CLASS_SALE", "CLASS", "TIP", "TIP");
        long creatorPayouts = 0;
        for (EarningLine e : earnings.findByYm(ym)) {
            Stream s = Stream.valueOf(e.getStream());
            if (!s.passThrough) creatorPayouts += e.getAmount();
            String kind = streamToKind.get(e.getStream());
            if (kind != null) row.apply(kind).platformNet -= e.getAmount();
        }
        boolean closed = settlement.isClosed(ym);
        if (!closed) creatorPayouts += pool.subPoolTotal() + pool.classPoolTotal() - pool.retained();

        // 커머스·체험: 총거래액 = 결제액, 순수익 = 수수료 공급가 − PG − 기여 배분
        for (ShopOrder o : orders.findByYm(ym)) {
            Row r = row.apply("COMMERCE");
            r.gross += o.getAmount();
            long supply = MoneyCalculator.supplyOf(o.getCommission(), p.vatRate());
            long attr = o.getAttributionCreatorId() == null ? 0 : MoneyCalculator.pct(supply, p.attributionShareOfCommission());
            r.platformNet += supply - o.getPgFee() - attr;
        }
        for (Experience.Booking b : bookings.findByYm(ym)) {
            Row r = row.apply("BOOKING");
            r.gross += b.getAmount();
            long pgFee = MoneyCalculator.pct(b.getAmount(), p.channelFee("WEB_PG"));
            long discount = b.getCommission() + b.getHostNet() - b.getAmount(); // 정가 − 결제액 = 마스터 할인(플랫폼 부담)
            r.platformNet += MoneyCalculator.supplyOf(b.getCommission(), p.vatRate()) - pgFee - Math.max(0, discount);
        }

        // 광고: 집행액(공급가) − 크리에이터 페이지 배분
        long adSpend = 0, adShare = 0;
        for (Object[] r : impressions.spendByCampaign(ym)) adSpend += ((Number) r[1]).longValue();
        for (Object[] r : impressions.spendByContextCreator(ym)) adShare += MoneyCalculator.pct(((Number) r[1]).longValue(), p.adCreatorShare());
        if (adSpend > 0) { Row r = row.apply("ADS"); r.gross += adSpend + MoneyCalculator.pct(adSpend, p.vatRate()); r.platformNet += adSpend - adShare; }
        if (!closed) creatorPayouts += adShare;
        for (Campaign c : campaigns.findByBillingModel("FLAT")) {
            if (!c.getStartDate().toString().startsWith(ym) || "REJECTED".equals(c.getStatus()) || "PENDING".equals(c.getStatus())) continue;
            Row r = row.apply("TIEUP");
            r.gross += c.getTotalBudget() + MoneyCalculator.pct(c.getTotalBudget(), p.vatRate());
            long share = c.getTieupCreatorId() == null ? 0 : MoneyCalculator.pct(c.getTotalBudget(), p.tieupCreatorShare());
            r.platformNet += c.getTotalBudget() - share;
            if (!closed) creatorPayouts += share;
        }
        if (by.containsKey("DATA_API")) {
            long dataPool = MoneyCalculator.pct(by.get("DATA_API").platformNet, p.dataLicenseCreatorShare());
            by.get("DATA_API").platformNet -= dataPool;
        }

        long gmv = by.values().stream().mapToLong(r -> r.gross).sum();
        long net = by.values().stream().mapToLong(r -> r.platformNet).sum();
        List<Map<String, Object>> rows = new ArrayList<>();
        by.forEach((k, v) -> rows.add(Map.of("stream", k, "gross", v.gross, "platformNet", v.platformNet)));

        Map<String, Long> plans = new LinkedHashMap<>();
        Instant now = Instant.now();
        subs.findAll().stream().filter(s -> s.entitled(now)).forEach(s -> plans.merge(s.getPlan(), 1L, Long::sum));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("month", ym);
        out.put("closed", closed);
        out.put("gmv", gmv);
        out.put("netRevenue", net);
        out.put("creatorPayouts", creatorPayouts);
        out.put("byStream", rows);
        out.put("subscribers", plans.entrySet().stream().map(e -> Map.of("plan", e.getKey(), "count", e.getValue())).toList());
        out.put("mau", engagements.activeUsers(ym));
        out.put("pendingModeration", recipes.countByStatus("REVIEW"));
        out.put("pendingCampaigns", campaigns.countByStatus("PENDING"));
        out.put("pendingPayouts", statements.countByStatus("CLOSED"));
        out.put("pool", Map.of("recognizedNet", pool.recognizedNet(), "subPool", pool.subPoolTotal(), "classPool", pool.classPoolTotal(),
                "retained", pool.retained(), "payingSubscribers", pool.payingSubscribers(), "engagedSubscribers", pool.engagedSubscribers()));
        return out;
    }
}
