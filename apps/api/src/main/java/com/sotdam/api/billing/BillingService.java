package com.sotdam.api.billing;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.course.ClassCourse;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.RevenuePolicy;
import com.sotdam.api.revenue.Stream;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 소비자 결제 → Purchase + 원장 + (즉시 확정 스트림이면) 크리에이터 수익 라인.
 *
 * 구독: 결제 시 공급가를 선수수익(DEFERRED_REVENUE)으로, 월 마감 때 인식분(월 1/1, 연 1/12)을 매출로 옮기고 크리에이터 풀을 배분한다.
 * 단품 레시피·클래스·응원: 결제 즉시 순매출 × 배분율을 크리에이터 몫으로 확정(환불 시 회수).
 */
@Service
public class BillingService {
    private final PurchaseRepository purchases;
    private final SubscriptionRepository subs;
    private final PolicyService policy;
    private final LedgerService ledger;
    private final EarningLineRepository earnings;
    private final RecipeRepository recipes;
    private final ClassCourseRepository classes;
    private final EntitlementService entitlements;

    public BillingService(PurchaseRepository purchases, SubscriptionRepository subs, PolicyService policy, LedgerService ledger,
                          EarningLineRepository earnings, RecipeRepository recipes, ClassCourseRepository classes, EntitlementService entitlements) {
        this.purchases = purchases;
        this.subs = subs;
        this.policy = policy;
        this.ledger = ledger;
        this.earnings = earnings;
        this.recipes = recipes;
        this.classes = classes;
        this.entitlements = entitlements;
    }

    // ───────── 구독 ─────────

    @Transactional
    public Purchase recordSubscriptionPayment(long userId, String plan, String period, String channel, long gross, String externalId, Instant paidAt) {
        if ("FREE".equals(plan)) throw ApiException.invalid("무료 요금제는 결제할 수 없어요");
        var existing = purchases.findByChannelAndExternalId(channel, externalId);
        if (existing.isPresent()) return existing.get(); // 웹훅 재전송 멱등 처리
        RevenuePolicy p = policy.current();
        var b = MoneyCalculator.consumer(gross, channel, p);
        Purchase pu = newPurchase(userId, "SUBSCRIPTION", channel, b, externalId, paidAt);
        pu.setPlan(plan);
        pu.setBillingPeriod(period);
        purchases.save(pu);
        ledger.txn("PURCHASE:" + pu.getId(), plan + " " + period + " 구독 결제(" + channel + ")")
                .debit("CASH", gross - b.channelFee())
                .debit("CHANNEL_FEE", b.channelFee())
                .credit("VAT_PAYABLE", b.vat())
                .credit("DEFERRED_REVENUE:SUBSCRIPTION", b.gross() - b.vat())
                .post();
        ZonedDateTime start = paidAt.atZone(Months.KST);
        applySubscription(userId, plan, period, channel, "ACTIVE",
                ("YEARLY".equals(period) ? start.plusYears(1) : start.plusMonths(1)).toInstant(), true, externalId);
        return pu;
    }

    @Transactional
    public Subscription applySubscription(long userId, String plan, String period, String channel, String status, Instant periodEnd,
                                          boolean willRenew, String externalId) {
        Subscription s = subs.findByUserId(userId).orElseGet(() -> { Subscription n = new Subscription(); n.setUserId(userId); return n; });
        s.setPlan(plan); s.setBillingPeriod(period); s.setChannel(channel); s.setStatus(status);
        s.setCurrentPeriodEnd(periodEnd); s.setWillRenew(willRenew); s.setExternalId(externalId); s.setUpdatedAt(Instant.now());
        s.setPausedUntil(null);
        return subs.save(s);
    }

    @Transactional
    public Subscription webCheckout(long userId, String plan, String period, boolean instantMode) {
        if (!instantMode) throw ApiException.conflict("PG 결제창에서 승인한 뒤 /billing/webhooks/pg 로 확정돼요");
        PlanCatalog.of(plan);
        if (!"MONTHLY".equals(period) && !"YEARLY".equals(period)) throw ApiException.invalid("결제 주기는 MONTHLY 또는 YEARLY예요");
        Subscription cur = subs.findByUserId(userId).orElse(null);
        if (cur != null && cur.entitled(Instant.now()) && cur.getPlan().equals(plan) && cur.isWillRenew())
            throw ApiException.conflict("이미 이용 중인 요금제예요");
        recordSubscriptionPayment(userId, plan, period, "WEB_PG", PlanCatalog.price(plan, period), "web-" + UUID.randomUUID(), Instant.now());
        return subs.findByUserId(userId).orElseThrow();
    }

    @Transactional
    public Subscription cancel(long userId) {
        Subscription s = subs.findByUserId(userId).orElseThrow(() -> ApiException.notFound("구독"));
        if (!"WEB_PG".equals(s.getChannel())) throw ApiException.conflict("앱에서 결제한 구독은 App Store·Google Play 구독 관리에서 해지해요");
        s.setWillRenew(false);
        s.setStatus("CANCELED");
        s.setUpdatedAt(Instant.now());
        return s;
    }

    @Transactional
    public Subscription pause(long userId, int months) {
        if (months < 1 || months > 3) throw ApiException.invalid("일시정지는 1~3개월이에요");
        Subscription s = subs.findByUserId(userId).orElseThrow(() -> ApiException.notFound("구독"));
        if (!"WEB_PG".equals(s.getChannel())) throw ApiException.conflict("앱 구독의 일시정지는 Google Play 구독 관리에서 해요");
        s.setStatus("PAUSED");
        s.setPausedUntil(s.getCurrentPeriodEnd().atZone(Months.KST).plusMonths(months).toInstant());
        s.setUpdatedAt(Instant.now());
        return s;
    }

    // ───────── 단품 레시피 · 클래스 · 응원 ─────────

    @Transactional
    public Purchase purchase(long userId, String kind, long targetId, Long tipAmount, String channel, String externalId) {
        return purchase(userId, kind, targetId, tipAmount, channel, externalId, null);
    }

    /** 결제 대상 확인 결과: 금액·받는 사람·수익 흐름·배분율 */
    public record Priced(long gross, long payee, Stream stream, BigDecimal share, String title) {}

    /** 구매 전 검사와 금액 계산(저장하지 않는다). 웹 결제 의도·실제 구매가 같은 규칙을 쓴다. */
    @Transactional(readOnly = true)
    public Priced price(long userId, String kind, long targetId, Long tipAmount) {
        RevenuePolicy p = policy.current();
        String title;
        long gross;
        long payee;
        Stream stream;
        BigDecimal share;
        switch (kind) {
            case "RECIPE" -> {
                Recipe r = recipes.findById(targetId).filter(x -> "PUBLISHED".equals(x.getStatus())).orElseThrow(() -> ApiException.notFound("레시피"));
                if (!"PAID".equals(r.getAccessType()) || r.getPriceKrw() == null) throw ApiException.invalid("단품으로 파는 레시피가 아니에요");
                if (purchases.existsByUserIdAndKindAndTargetIdAndRefundedFalse(userId, "RECIPE", targetId)) throw ApiException.conflict("이미 산 레시피예요");
                gross = r.getPriceKrw(); payee = r.getCreatorId(); title = r.getTitle(); stream = Stream.PAID_RECIPE; share = p.paidRecipeCreatorShare();
            }
            case "CLASS" -> {
                ClassCourse c = classes.findById(targetId).filter(ClassCourse::isActive).orElseThrow(() -> ApiException.notFound("클래스"));
                if (purchases.existsByUserIdAndKindAndTargetIdAndRefundedFalse(userId, "CLASS", targetId)) throw ApiException.conflict("이미 수강 중인 클래스예요");
                if (c.isIncludedInMaster() && entitlements.classIncluded(userId)) throw ApiException.conflict("마스터 패스에 포함된 클래스라 바로 볼 수 있어요");
                gross = "MASTER".equals(entitlements.planOf(userId)) ? MoneyCalculator.pct(c.getPriceKrw(), new BigDecimal("0.9")) : c.getPriceKrw();
                payee = c.getCreatorId(); title = c.getTitle(); stream = Stream.CLASS_SALE; share = p.classCreatorShare();
            }
            case "TIP" -> {
                Recipe r = recipes.findById(targetId).orElseThrow(() -> ApiException.notFound("레시피"));
                if (tipAmount == null || tipAmount < 1_000 || tipAmount > 100_000) throw ApiException.invalid("응원은 1,000원~100,000원이에요");
                if (r.getCreatorId() == userId) throw ApiException.invalid("내 레시피는 응원할 수 없어요");
                gross = tipAmount; payee = r.getCreatorId(); title = r.getTitle() + " 응원"; stream = Stream.TIP; share = p.tipCreatorShare();
            }
            default -> throw ApiException.invalid("알 수 없는 구매 종류예요: " + kind);
        }
        return new Priced(gross, payee, stream, share, title);
    }

    /** storeGross: 앱스토어 가격 단계로 결제된 실제 금액(검증 후). 웹은 null → 대상 가격(마스터 할인 포함)으로 계산 */
    @Transactional
    public Purchase purchase(long userId, String kind, long targetId, Long tipAmount, String channel, String externalId, Long storeGross) {
        RevenuePolicy p = policy.current();
        Priced pr = price(userId, kind, targetId, tipAmount);
        long gross = pr.gross();
        long payee = pr.payee();
        Stream stream = pr.stream();
        BigDecimal share = pr.share();
        if (storeGross != null) gross = storeGross;
        var b = MoneyCalculator.consumer(gross, channel, p);
        Purchase pu = newPurchase(userId, kind, channel, b, externalId, Instant.now());
        pu.setTargetId(targetId);
        pu.setPayeeId(payee);
        purchases.save(pu);
        long creatorShare = MoneyCalculator.pct(b.net(), share);
        ledger.txn("PURCHASE:" + pu.getId(), stream + " 결제(" + channel + ")")
                .debit("CASH", gross - b.channelFee())
                .debit("CHANNEL_FEE", b.channelFee())
                .credit("VAT_PAYABLE", b.vat())
                .credit("REVENUE:" + stream, b.gross() - b.vat())
                .debit("CREATOR_COST:" + stream, creatorShare)
                .credit("CREATOR_PAYABLE:" + payee, creatorShare)
                .post();
        earnings.save(new EarningLine(payee, pu.getYm(), stream, creatorShare, false, "PURCHASE:" + pu.getId(),
                label(stream) + " · 결제 " + gross + "원 → 순매출 " + b.net() + "원 × " + share.movePointRight(2).stripTrailingZeros().toPlainString() + "%"));
        return pu;
    }

    // ───────── B2B: 파트너 프로 · 데이터 라이선스 ─────────

    @Transactional
    public Purchase businessPayment(long payerId, String kind, long supply, String externalId, String memo) {
        RevenuePolicy p = policy.current();
        long gross = supply + MoneyCalculator.pct(supply, p.vatRate());
        var b = MoneyCalculator.consumer(gross, "WEB_PG", p);
        Purchase pu = newPurchase(payerId, kind, "WEB_PG", b, externalId, Instant.now());
        purchases.save(pu);
        ledger.txn("PURCHASE:" + pu.getId(), memo)
                .debit("CASH", gross - b.channelFee())
                .debit("CHANNEL_FEE", b.channelFee())
                .credit("VAT_PAYABLE", b.vat())
                .credit("REVENUE:" + kind, b.gross() - b.vat())
                .post();
        return pu;
    }

    // ───────── 환불 ─────────

    /**
     * 전액 환불. 즉시 확정 스트림은 크리에이터 몫을 이번 달 조정(음수)으로 회수한다.
     * 구독은 아직 인식하지 않은 선수수익을 지우고, 이미 배분한 풀은 회수하지 않는다(플랫폼 부담 — 크리에이터 보호).
     */
    @Transactional
    public void refund(Purchase pu, String reason) {
        if (pu.isRefunded()) return;
        pu.setRefunded(true);
        pu.setRefundedAt(Instant.now());
        long supply = pu.getGross() - pu.getVat();
        var t = ledger.txn("REFUND:" + pu.getId(), "환불 · " + reason)
                .debit("VAT_PAYABLE", pu.getVat())
                .credit("CASH", pu.getGross() - pu.getChannelFee())
                .credit("CHANNEL_FEE", pu.getChannelFee());
        if ("SUBSCRIPTION".equals(pu.getKind())) {
            long recognized = SubscriptionRecognition.recognizedSupplyUntil(pu, Months.currentYm(), false); // 마감 끝난 달까지만 인식됨
            t.debit("REFUND", recognized).debit("DEFERRED_REVENUE:SUBSCRIPTION", supply - recognized);
            subs.findByUserId(pu.getUserId()).ifPresent(s -> { s.setStatus("EXPIRED"); s.setWillRenew(false); s.setCurrentPeriodEnd(Instant.now()); });
        } else {
            t.debit("REFUND", supply);
            if (pu.getPayeeId() != null) {
                Stream stream = switch (pu.getKind()) { case "RECIPE" -> Stream.PAID_RECIPE; case "CLASS" -> Stream.CLASS_SALE; default -> Stream.TIP; };
                long clawback = earnings.findByRef("PURCHASE:" + pu.getId()).stream().mapToLong(EarningLine::getAmount).sum();
                t.debit("CREATOR_PAYABLE:" + pu.getPayeeId(), clawback).credit("CREATOR_COST:" + stream, clawback);
                earnings.save(new EarningLine(pu.getPayeeId(), Months.currentYm(), stream, -clawback, true, "REFUND:" + pu.getId(), label(stream) + " 환불 회수"));
            }
        }
        t.post();
    }

    private Purchase newPurchase(long userId, String kind, String channel, MoneyCalculator.Breakdown b, String externalId, Instant paidAt) {
        Purchase pu = new Purchase();
        pu.setUserId(userId); pu.setKind(kind); pu.setChannel(channel);
        pu.setGross(b.gross()); pu.setVat(b.vat()); pu.setChannelFee(b.channelFee()); pu.setNet(b.net());
        pu.setExternalId(externalId == null ? kind.toLowerCase() + "-" + UUID.randomUUID() : externalId);
        pu.setPaidAt(paidAt); pu.setYm(Months.ym(paidAt));
        return pu;
    }

    static String label(Stream s) {
        return switch (s) {
            case PAID_RECIPE -> "단품 레시피";
            case CLASS_SALE -> "클래스 판매";
            case TIP -> "응원";
            default -> s.name();
        };
    }
}
