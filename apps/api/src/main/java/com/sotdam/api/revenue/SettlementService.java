package com.sotdam.api.revenue;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.common.Allocation;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;

/**
 * 월 마감(정산). 같은 달은 한 번만 마감한다(멱등 보장: settlement_runs PK).
 *  ① 구독 매출 인식 + 사용자 중심 풀 배분(레시피 풀·클래스 풀)
 *  ② 광고: 캠페인 집행액 매출 인식(공급가 + VAT 청구), 크리에이터 페이지 노출분 50% 배분
 *  ③ 타이업(FLAT): 시작 월에 계약액 인식, 수행 크리에이터 70%
 *  ④ 데이터 라이선스: 그달 B2B 데이터 매출의 50%를 참여 크리에이터에게 공개 레시피 수 비율로
 *  ⑤ 정산서: 이번 달 라인 + 지난달 이월 라인 → 원천징수(개인 3.3%, 10원 미만 절사) / 사업자 VAT(용역 스트림 10%) → 지급액
 *     지급액이 최소 지급액 미만이거나 합계가 0 이하이면 CARRIED(다음 달로 라인째 이월)
 */
@Service
public class SettlementService {
    public record Line(String stream, String description, long amount, boolean carried) {}
    public record CloseResult(int statements, long totalPayable) {}

    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.notify.NotificationService notifications;
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.b2b.B2bRevenue b2bRevenue;

    private final PolicyService policy;
    private final PoolDistributor pools;
    private final LedgerService ledger;
    private final EarningLineRepository earnings;
    private final StatementRepository statements;
    private final SettlementRun.Repo runs;
    private final AdRepos.Impressions impressions;
    private final AdRepos.Campaigns campaigns;
    private final PurchaseRepository purchases;
    private final CreatorProfileRepository profiles;
    private final RecipeRepository recipes;

    public SettlementService(PolicyService policy, PoolDistributor pools, LedgerService ledger, EarningLineRepository earnings,
                             StatementRepository statements, SettlementRun.Repo runs, AdRepos.Impressions impressions,
                             AdRepos.Campaigns campaigns, PurchaseRepository purchases, CreatorProfileRepository profiles, RecipeRepository recipes) {
        this.policy = policy;
        this.pools = pools;
        this.ledger = ledger;
        this.earnings = earnings;
        this.statements = statements;
        this.runs = runs;
        this.impressions = impressions;
        this.campaigns = campaigns;
        this.purchases = purchases;
        this.profiles = profiles;
        this.recipes = recipes;
    }

    @Transactional
    public CloseResult close(String ym, long byUserId) {
        YearMonth m = Months.parse(ym);
        if (!m.isBefore(YearMonth.now(Months.KST))) throw ApiException.invalid("지난 달만 마감할 수 있어요");
        if (runs.existsById(ym)) throw ApiException.conflict(ym + "은(는) 이미 마감했어요");
        RevenuePolicy p = policy.current();
        Map<String, Object> summary = new LinkedHashMap<>();

        // ① 구독 매출 인식 + 풀 배분
        PoolDistributor.Result r = pools.compute(ym, p);
        ledger.txn("CLOSE:" + ym + ":SUB", ym + " 구독 매출 인식")
                .debit("DEFERRED_REVENUE:SUBSCRIPTION", r.recognizedSupply())
                .credit("REVENUE:SUBSCRIPTION", r.recognizedSupply()).post();
        accrue(ym, Stream.SUB_POOL, r.subPool(), "CLOSE:" + ym + ":SUB_POOL",
                c -> "구독 크리에이터 풀 · 구독자 참여 " + r.creatorPoints().getOrDefault(c, 0L) + "점");
        accrue(ym, Stream.CLASS_POOL, r.classPool(), "CLOSE:" + ym + ":CLASS_POOL", c -> "마스터 패스 클래스 풀 · 시청 분 비율");
        summary.put("recognizedSubscriptionSupply", r.recognizedSupply());
        summary.put("subPool", r.subPoolTotal());
        summary.put("classPool", r.classPoolTotal());
        summary.put("poolRetained", r.retained());

        // ② 광고 집행액
        long adSpend = 0;
        Map<Long, Long> byAdvertiser = new TreeMap<>();
        for (Object[] row : impressions.spendByCampaign(ym)) {
            long cost = ((Number) row[1]).longValue();
            if (cost == 0) continue;
            Campaign c = campaigns.findById(((Number) row[0]).longValue()).orElseThrow();
            byAdvertiser.merge(c.getAdvertiserId(), cost, Long::sum);
            adSpend += cost;
        }
        for (var e : byAdvertiser.entrySet()) {
            long vat = MoneyCalculator.pct(e.getValue(), p.vatRate());
            ledger.txn("CLOSE:" + ym + ":ADS:" + e.getKey(), ym + " 광고 집행 청구")
                    .debit("AD_RECEIVABLE:" + e.getKey(), e.getValue() + vat)
                    .credit("VAT_PAYABLE", vat)
                    .credit("REVENUE:ADS", e.getValue()).post();
        }
        Map<Long, Long> adShare = new TreeMap<>();
        for (Object[] row : impressions.spendByContextCreator(ym))
            adShare.put(((Number) row[0]).longValue(), MoneyCalculator.pct(((Number) row[1]).longValue(), p.adCreatorShare()));
        accrue(ym, Stream.AD_SHARE, adShare, "CLOSE:" + ym + ":AD_SHARE", c -> "내 레시피 화면 광고 수익 배분");
        summary.put("adSpend", adSpend);

        // ③ 타이업
        long tieups = 0;
        Map<Long, Long> tieupShare = new TreeMap<>();
        for (Campaign c : campaigns.findByBillingModel("FLAT")) {
            if (!YearMonth.from(c.getStartDate()).equals(m) || "REJECTED".equals(c.getStatus()) || "PENDING".equals(c.getStatus())) continue;
            long fee = c.getTotalBudget();
            long vat = MoneyCalculator.pct(fee, p.vatRate());
            ledger.txn("CLOSE:" + ym + ":TIEUP:" + c.getId(), "타이업 계약 · " + c.getName())
                    .debit("AD_RECEIVABLE:" + c.getAdvertiserId(), fee + vat)
                    .credit("VAT_PAYABLE", vat)
                    .credit("REVENUE:TIEUP", fee).post();
            c.setSpent(fee);
            tieups += fee;
            if (c.getTieupCreatorId() != null) tieupShare.merge(c.getTieupCreatorId(), MoneyCalculator.pct(fee, p.tieupCreatorShare()), Long::sum);
        }
        accrue(ym, Stream.TIEUP, tieupShare, "CLOSE:" + ym + ":TIEUP", c -> "브랜드 타이업 수행");
        summary.put("tieups", tieups);

        // ④ 데이터 라이선스
        long dataSupply = purchases.findByKindAndYmAndRefundedFalse("DATA_API", ym).stream().mapToLong(x -> x.getGross() - x.getVat()).sum();
        long dataPool = MoneyCalculator.pct(dataSupply, p.dataLicenseCreatorShare());
        Map<Long, BigDecimal> dataWeights = new TreeMap<>();
        for (CreatorProfile cp : profiles.findByDataLicenseOptInTrue()) {
            long n = recipes.countByCreatorIdAndStatus(cp.getUserId(), "PUBLISHED");
            if (n > 0) dataWeights.put(cp.getUserId(), BigDecimal.valueOf(n));
        }
        accrue(ym, Stream.DATA_LICENSE, Allocation.allocate(dataPool, dataWeights), "CLOSE:" + ym + ":DATA", c -> "레시피 데이터 라이선스 참여");
        summary.put("dataLicenseSupply", dataSupply);

        // ④-2 v3 B2B(B3): 팀 이용권 매출 인식·TEAM_POOL, 데이터 API PRO → DATA_API
        summary.putAll(b2bRevenue.close(ym));

        // ⑤ 정산서
        TreeSet<Long> payees = new TreeSet<>(earnings.payeesIn(ym));
        String prev = m.minusMonths(1).toString();
        statements.findByYmAndStatus(prev, "CARRIED").forEach(s -> payees.add(s.getPayeeId()));
        int count = 0;
        long totalPayable = 0;
        for (Long payee : payees) {
            Statement s = buildStatement(payee, ym, prev, p);
            statements.save(s);
            count++;
            notifications.notify(payee, "STATEMENT_READY", "{ym} 정산서가 나왔어요", com.sotdam.api.notify.NotificationService.p("ym", ym),
                    "CARRIED".equals(s.getStatus()) ? "이번 달 지급액이 {amount}원이라 다음 달로 이월돼요" : "지급 예정 {amount}원", com.sotdam.api.notify.NotificationService.p("amount", s.getPayable()), "/studio/earnings");
            if (!"CARRIED".equals(s.getStatus())) totalPayable += s.getPayable();
        }
        summary.put("statements", count);
        summary.put("totalPayable", totalPayable);

        SettlementRun run = new SettlementRun();
        run.setYm(ym); run.setClosedAt(Instant.now()); run.setClosedBy(byUserId); run.setSummaryJson(Json.write(summary));
        runs.save(run);
        return new CloseResult(count, totalPayable);
    }

    Statement buildStatement(long payee, String ym, String prevYm, RevenuePolicy p) {
        List<Line> lines = new ArrayList<>();
        long gross = 0, adjustments = 0, carried = 0;
        for (EarningLine e : earnings.findByPayeeIdAndYm(payee, ym)) {
            lines.add(new Line(e.getStream(), e.getDescription(), e.getAmount(), false));
            if (e.isAdjustment()) adjustments += e.getAmount(); else gross += e.getAmount();
        }
        var prev = statements.findByPayeeIdAndYm(payee, prevYm).filter(s -> "CARRIED".equals(s.getStatus()));
        if (prev.isPresent()) {
            for (Line l : linesOf(prev.get())) {
                lines.add(new Line(l.stream(), "[이월] " + l.description().replace("[이월] ", ""), l.amount(), true));
                carried += l.amount();
            }
        }
        long total = gross + adjustments + carried;
        boolean business = profiles.findById(payee).map(CreatorProfile::isBusiness).orElse(false);
        long withholding = business ? 0 : MoneyCalculator.withholding(total, p.withholdingRate());
        long serviceAmount = lines.stream().filter(l -> Stream.valueOf(l.stream()).serviceFee).mapToLong(Line::amount).sum();
        long vat = business && serviceAmount > 0 ? MoneyCalculator.pct(serviceAmount, p.vatRate()) : 0;
        long payable = total - withholding + vat;

        Statement s = new Statement();
        s.setPayeeId(payee); s.setYm(ym); s.setGross(gross); s.setCarriedOver(carried); s.setAdjustments(adjustments); s.setTotal(total);
        s.setWithholdingTax(withholding); s.setVat(vat); s.setPayable(payable); s.setLinesJson(Json.write(lines));
        if (total <= 0 || payable < p.minPayout()) {
            s.setStatus("CARRIED");
        } else {
            s.setStatus("CLOSED");
            s.setPayoutDate(YearMonth.parse(ym).plusMonths(1).atDay(p.payoutDayOfMonth()));
        }
        return s;
    }

    /** 지급 완료: 미지급금 해소, 원천세 예수, 사업자 VAT는 매입세액(VAT_INPUT)으로 */
    @Transactional
    public void markPaid(long statementId) {
        Statement s = statements.findById(statementId).orElseThrow(() -> ApiException.notFound("정산서"));
        if (!"CLOSED".equals(s.getStatus())) throw ApiException.conflict("지급 대기 상태의 정산서만 지급할 수 있어요");
        ledger.txn("PAYOUT:" + s.getId(), s.getYm() + " 정산 지급")
                .debit("CREATOR_PAYABLE:" + s.getPayeeId(), s.getTotal())
                .debit("VAT_INPUT", s.getVat())
                .credit("CASH", s.getPayable())
                .credit("WITHHOLDING_PAYABLE", s.getWithholdingTax()).post();
        s.setStatus("PAID");
        s.setPaidAt(Instant.now());
        notifications.notify(s.getPayeeId(), "PAYOUT_PAID", "{ym} 정산금을 보냈어요", com.sotdam.api.notify.NotificationService.p("ym", s.getYm()), "{amount}원 · 등록한 계좌로 지급했어요", com.sotdam.api.notify.NotificationService.p("amount", s.getPayable()), "/studio/earnings");
    }

    public static List<Line> linesOf(Statement s) {
        return Json.read(s.getLinesJson(), new TypeReference<List<Line>>() {});
    }

    private void accrue(String ym, Stream stream, Map<Long, Long> amounts, String ref, java.util.function.LongFunction<String> desc) {
        long total = amounts.values().stream().mapToLong(Long::longValue).sum();
        if (total == 0) return;
        var t = ledger.txn(ref, ym + " " + stream + " 배분").debit("CREATOR_COST:" + stream, total);
        for (var e : amounts.entrySet()) {
            if (e.getValue() == 0) continue;
            t.credit("CREATOR_PAYABLE:" + e.getKey(), e.getValue());
            earnings.save(new EarningLine(e.getKey(), ym, stream, e.getValue(), false, ref, desc.apply(e.getKey())));
        }
        t.post();
    }

    public boolean isClosed(String ym) { return runs.existsById(ym); }
}
