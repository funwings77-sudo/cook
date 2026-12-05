package com.sotdam.api.b2b;

import com.sotdam.api.billing.BillingService;
import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.billing.SubscriptionRecognition;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.jobs.Job;
import com.sotdam.api.jobs.JobService;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.SettlementService;
import com.sotdam.api.team.Team;
import com.sotdam.api.team.TeamService;
import java.time.Instant;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 사업자(B2B) 웹 결제 4종 — PaymentService의 checkout(quote)·confirm(fulfill)·cancel(reverse)에서 부른다. 앱 결제 없음, BUSINESS만.
 *
 * 원장(가격은 모두 부가세 포함, 웹 PG 수수료는 결제액 기준):
 *  JOB_POST · HIRING_PLAN · API_PLAN : 차) CASH(결제액−PG) · CHANNEL_FEE / 대) VAT_PAYABLE · REVENUE:{종류}(공급가) — 결제 즉시 매출
 *  TEAM_SEATS                       : 대) DEFERRED_REVENUE:TEAM_SEATS(공급가) — 월 마감 때 1/개월 수씩 REVENUE:TEAM_SEATS로 인식(B2bRevenue)
 *  채용(JOB_POST·HIRING_PLAN)은 플랫폼 매출 100%. TEAM_POOL·DATA_API 배분은 월 마감에서.
 * 취소: 즉시 매출 종류는 BillingService.refund(REFUND 공급가). TEAM_SEATS는 이미 마감된 달까지 인식한 만큼 REFUND, 나머지는 선수수익을 지운다.
 * 이미 배분한 풀은 회수하지 않는다(구독과 같은 원칙 — 크리에이터 보호, 플랫폼 부담).
 */
@Service
public class B2bCheckout {
    public static final List<String> KINDS = List.of("JOB_POST", "HIRING_PLAN", "TEAM_SEATS", "API_PLAN");

    public record Quote(String orderName, long amount) {}

    private final B2b.Guard guard;
    private final JobService jobs;
    private final TeamService teams;
    private final BillingService billing;
    private final PurchaseRepository purchases;
    private final PolicyService policy;
    private final LedgerService ledger;
    private final SettlementService settlement;

    public B2bCheckout(B2b.Guard guard, JobService jobs, TeamService teams, BillingService billing, PurchaseRepository purchases, PolicyService policy,
                       LedgerService ledger, SettlementService settlement) {
        this.guard = guard;
        this.jobs = jobs;
        this.teams = teams;
        this.billing = billing;
        this.purchases = purchases;
        this.policy = policy;
        this.ledger = ledger;
        this.settlement = settlement;
    }

    public static boolean handles(String kind) { return KINDS.contains(kind); }

    /** 결제 전 검사·금액(이행 때 같은 규칙으로 다시 계산해 대조한다) */
    @Transactional(readOnly = true)
    public Quote quote(long uid, String kind, Long jobId, Integer seats, Integer months, String plan) {
        guard.requireBusiness(uid);
        return switch (kind) {
            case "JOB_POST" -> {
                if (jobId == null) throw ApiException.invalid("jobId가 필요해요");
                Job j = jobs.checkPayable(jobId, uid);
                yield new Quote("채용 공고 30일 · " + j.getTitle(), B2b.JOB_POST_KRW);
            }
            case "HIRING_PLAN" -> new Quote("솥담 채용 이용권 1개월", B2b.HIRING_PLAN_KRW);
            case "TEAM_SEATS" -> {
                if (seats == null || months == null) throw ApiException.invalid("좌석 수와 기간이 필요해요");
                long gross = B2b.teamSeatsGross(seats, months);
                teams.checkSeats(uid, seats);
                yield new Quote("솥담 팀 이용권 " + seats + "석 × " + months + "개월", gross);
            }
            case "API_PLAN" -> {
                if (!"PRO".equals(plan)) throw ApiException.invalid("데이터 API 요금제는 PRO만 결제해요");
                yield new Quote("솥담 데이터 API PRO 1개월", B2b.API_PRO_KRW);
            }
            default -> throw ApiException.invalid("알 수 없는 결제 종류예요: " + kind);
        };
    }

    /** 이행: 구매·원장 기록 후 대상(공고 게시·이용권·팀 좌석)을 만든다. 돌려준 값 = 구매 id */
    @Transactional
    public Purchase fulfill(long uid, String kind, Long jobId, Integer seats, Integer months, String plan, long expectedAmount, String externalId, String orderNo) {
        Quote q = quote(uid, kind, jobId, seats, months, plan);
        if (q.amount() != expectedAmount) throw ApiException.conflict("그사이 가격이 바뀌었어요. 다시 결제해 주세요");
        Purchase pu = switch (kind) {
            case "JOB_POST" -> {
                jobs.openPaid(jobId, uid);
                yield record(uid, kind, q.amount(), externalId, jobId, null, null, false, q.orderName());
            }
            case "HIRING_PLAN" -> {
                Instant until = guard.extendMonth(uid, "HIRING");
                jobs.syncPlanJobs(uid, until);
                yield record(uid, kind, q.amount(), externalId, null, "HIRING", "MONTHLY", false, q.orderName());
            }
            case "TEAM_SEATS" -> {
                Team t = teams.applySeats(uid, seats, months);
                yield record(uid, kind, q.amount(), externalId, t.getId(), "TEAM", "M" + months, true, q.orderName());
            }
            case "API_PLAN" -> {
                guard.extendMonth(uid, "API");
                yield record(uid, kind, q.amount(), externalId, null, "PRO", "MONTHLY", false, q.orderName());
            }
            default -> throw ApiException.invalid("알 수 없는 결제 종류예요: " + kind);
        };
        pu.setPaymentOrderNo(orderNo);
        return pu;
    }

    /** 결제 취소: 원장 역분개(환불) + 대상 되돌리기 */
    @Transactional
    public void reverse(Purchase pu, String reason) {
        if (pu.isRefunded()) return;
        switch (pu.getKind()) {
            case "JOB_POST" -> { billing.refund(pu, reason); if (pu.getTargetId() != null) jobs.closePaid(pu.getTargetId()); }
            case "HIRING_PLAN" -> { billing.refund(pu, reason); jobs.syncPlanJobs(pu.getUserId(), guard.revokeMonth(pu.getUserId(), "HIRING")); }
            case "API_PLAN" -> { billing.refund(pu, reason); guard.revokeMonth(pu.getUserId(), "API"); }
            case "TEAM_SEATS" -> { refundDeferred(pu, reason); teams.revokeSeats(pu.getUserId(), monthsOf(pu)); }
            default -> billing.refund(pu, reason);
        }
    }

    /** 팀 이용권 결제(기간 n개월) — billingPeriod "M{n}" */
    public static int monthsOf(Purchase pu) {
        String p = pu.getBillingPeriod();
        return p != null && p.startsWith("M") ? Integer.parseInt(p.substring(1)) : 1;
    }

    /** n개월 중 i번째 달에 인식할 공급가(나머지 원은 앞달부터 1원씩) */
    public static long supplyPortion(Purchase pu, String ym) {
        int n = monthsOf(pu);
        int i = (int) YearMonth.parse(pu.getYm()).until(YearMonth.parse(ym), java.time.temporal.ChronoUnit.MONTHS);
        if (i < 0 || i >= n) return 0;
        return SubscriptionRecognition.portion(pu.getGross() - pu.getVat(), n, i);
    }

    private void refundDeferred(Purchase pu, String reason) {
        pu.setRefunded(true);
        pu.setRefundedAt(Instant.now());
        long supply = pu.getGross() - pu.getVat();
        long recognized = 0;
        YearMonth start = YearMonth.parse(pu.getYm());
        for (int i = 0; i < monthsOf(pu); i++) {
            String ym = start.plusMonths(i).toString();
            if (settlement.isClosed(ym)) recognized += supplyPortion(pu, ym);
        }
        ledger.txn("REFUND:" + pu.getId(), "환불 · " + reason)
                .debit("VAT_PAYABLE", pu.getVat())
                .credit("CASH", pu.getGross() - pu.getChannelFee())
                .credit("CHANNEL_FEE", pu.getChannelFee())
                .debit("REFUND", recognized)
                .debit("DEFERRED_REVENUE:TEAM_SEATS", supply - recognized)
                .post();
    }

    /** 결제 기록 + 원장. 공개해 둔 이유: 시드(ProSeeder)가 결제창 없이 같은 규칙으로 기록 */
    @Transactional
    public Purchase record(long uid, String kind, long gross, String externalId, Long targetId, String plan, String period, boolean deferred, String memo) {
        var b = MoneyCalculator.consumer(gross, "WEB_PG", policy.current());
        Purchase pu = new Purchase();
        pu.setUserId(uid); pu.setKind(kind); pu.setChannel("WEB_PG");
        pu.setGross(b.gross()); pu.setVat(b.vat()); pu.setChannelFee(b.channelFee()); pu.setNet(b.net());
        pu.setExternalId(externalId == null ? kind.toLowerCase() + "-" + UUID.randomUUID() : externalId);
        pu.setPaidAt(Instant.now()); pu.setYm(Months.ym(pu.getPaidAt()));
        pu.setTargetId(targetId); pu.setPlan(plan); pu.setBillingPeriod(period);
        purchases.save(pu);
        ledger.txn("PURCHASE:" + pu.getId(), memo + " (WEB_PG)")
                .debit("CASH", b.gross() - b.channelFee())
                .debit("CHANNEL_FEE", b.channelFee())
                .credit("VAT_PAYABLE", b.vat())
                .credit(deferred ? "DEFERRED_REVENUE:" + kind : "REVENUE:" + kind, b.gross() - b.vat())
                .post();
        return pu;
    }
}
