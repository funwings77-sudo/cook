package com.sotdam.api.payment;

import com.sotdam.api.billing.BillingService;
import com.sotdam.api.billing.PlanCatalog;
import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.billing.Subscription;
import com.sotdam.api.billing.SubscriptionRepository;
import com.sotdam.api.commerce.CommerceService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.experience.ExperienceService;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.CreatorProfileRepository;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 웹 결제(토스페이먼츠).
 *
 * 1) checkout: 대상·금액을 서버가 계산해 결제 의도(READY)를 만든다. 재고·좌석은 아직 잡지 않는다.
 * 2) 결제창 → successUrl 로 paymentKey 가 돌아오면
 * 3) confirm: [의도 잠금 → 금액 대조 → 이행(구매·주문·예약·원장) → PG 승인] 을 한 트랜잭션으로.
 *    PG 승인이 실패하면 이행이 롤백되고, 승인 뒤 저장이 실패하면 PG 결제를 자동 취소한다(돈만 빠져나가는 일이 없게).
 * 4) 웹 구독은 자동결제(빌링키): 카드 등록 → 첫 결제 → 매일 03:00 갱신 결제, 실패 시 하루씩 유예 3번 후 만료.
 */
@Service
public class PaymentService {
    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private static final List<String> DIGITAL = List.of("SUBSCRIPTION", "RECIPE", "CLASS", "TIP");
    public static final long PARTNER_PRO_SUPPLY_KRW = 49_000;
    private static final SecureRandom RND = new SecureRandom();
    private static final DateTimeFormatter ORDER_TS = DateTimeFormatter.ofPattern("yyMMddHHmmss").withZone(Months.KST);

    private final PaymentIntent.Repo intents;
    private final PgGateway gateway;
    private final CheckoutToken tokens;
    private final BillingService billing;
    private final PurchaseRepository purchases;
    private final SubscriptionRepository subs;
    private final CommerceService commerce;
    private final ExperienceService experiences;
    private final CreatorProfileRepository profiles;
    private final NotificationService notifications;
    private final TransactionTemplate tx;
    private final TransactionTemplate txNew;
    private final boolean instant;
    private final String webBase;
    private final long ttlMinutes;

    public PaymentService(PaymentIntent.Repo intents, PgGateway gateway, CheckoutToken tokens, BillingService billing, PurchaseRepository purchases,
                          SubscriptionRepository subs, CommerceService commerce, ExperienceService experiences, CreatorProfileRepository profiles,
                          NotificationService notifications, PlatformTransactionManager tm,
                          @Value("${sotdam.billing.instant-web-checkout}") boolean instant, @Value("${sotdam.web-base-url}") String webBase,
                          @Value("${sotdam.pg.intent-ttl-minutes}") long ttlMinutes) {
        this.intents = intents;
        this.gateway = gateway;
        this.tokens = tokens;
        this.billing = billing;
        this.purchases = purchases;
        this.subs = subs;
        this.commerce = commerce;
        this.experiences = experiences;
        this.profiles = profiles;
        this.notifications = notifications;
        this.tx = new TransactionTemplate(tm);
        this.txNew = new TransactionTemplate(tm);
        this.txNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.instant = instant;
        this.webBase = webBase.replaceAll("/$", "");
        this.ttlMinutes = ttlMinutes;
    }

    // ───────── 요청·응답 ─────────

    /** v3 B2B(B3): jobId(JOB_POST) · seats·months(TEAM_SEATS) · plan="PRO"(API_PLAN) · v4(S1): couponIds(ORDER) · liveId(LIVE) · applicationId(SPONSORSHIP) */
    public record Payload(String plan, String period, Long targetId, Long amountKrw, List<CommerceService.Item> items, Long attributionRecipeId,
                          Long experienceId, Long slotId, Integer people, Long jobId, Integer seats, Integer months,
                          List<Long> couponIds, Long liveId, Long applicationId) {}

    public record CheckoutRequest(String kind, String returnTo, String plan, String period, Long targetId, Long amountKrw,
                                  List<CommerceService.Item> items, Long attributionRecipeId, Long experienceId, Long slotId, Integer people,
                                  Long jobId, Integer seats, Integer months,
                                  List<Long> couponIds, Long liveId, Long applicationId) {}

    /** v4(S1) 라이브 강좌(LIVE) · 브랜드 협찬비(SPONSORSHIP) */
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.live.LiveService lives;
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.sponsor.SponsorService sponsors;

    /** v3 사업자(B2B) 결제 4종: 채용 공고·채용 이용권·팀 이용권·데이터 API PRO */
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.b2b.B2bCheckout b2b;

    public record View(String orderNo, String kind, String orderName, long amountKrw, String status, String mode, String provider, String clientKey,
                       String customerKey, String checkoutUrl, String checkoutToken, String successUrl, String failUrl, String appReturnUrl,
                       Long resultId, String expiresAt, String failReason, String createdAt) {}

    public record AdminView(String orderNo, String kind, String orderName, long amountKrw, String status, String mode, String provider,
                            Long resultId, String failReason, String createdAt, String expiresAt, long userId, String paymentKey, String method,
                            String customerKey) {}

    record Quote(String orderName, long amount) {}

    public static ApiException paymentFailed(String msg) { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "PAYMENT_FAILED", msg); }

    // ───────── 1. 결제 의도 ─────────

    public View checkout(long uid, CheckoutRequest r) {
        if (r == null || r.kind() == null) throw ApiException.invalid("kind가 필요해요");
        boolean app = "app".equals(r.returnTo());
        if (app && DIGITAL.contains(r.kind())) throw ApiException.invalid("앱에서는 구독·레시피·클래스·응원을 인앱결제로 구매해요(스토어 규정)");
        if (app && (com.sotdam.api.b2b.B2bCheckout.handles(r.kind()) || "SPONSORSHIP".equals(r.kind()))) throw ApiException.invalid("사업자 상품은 웹(스튜디오)에서만 결제해요");
        Payload payload = new Payload(r.plan(), r.period(), r.targetId(), r.amountKrw(), r.items(), r.attributionRecipeId(), r.experienceId(), r.slotId(), r.people(),
                r.jobId(), r.seats(), r.months(), r.couponIds(), r.liveId(), r.applicationId());
        Quote q = quote(uid, r.kind(), payload);
        if (q.amount() <= 0) throw ApiException.invalid("결제 금액이 0원이에요");
        return tx.execute(st -> {
            PaymentIntent pi = new PaymentIntent();
            pi.setOrderNo(newOrderNo());
            pi.setUserId(uid);
            pi.setKind(r.kind());
            pi.setPayload(Json.write(payload));
            pi.setOrderName(q.orderName());
            pi.setAmount(q.amount());
            pi.setReturnTo(app ? "app" : "web");
            pi.setCustomerKey("cus_" + UUID.randomUUID().toString().replace("-", "")); // 회원 id를 노출하지 않는 무작위 고객 키
            pi.setExpiresAt(Instant.now().plus(Duration.ofMinutes(ttlMinutes)));
            if (instant) {
                pi.setMode("INSTANT");
                pi.setProvider("DEV");
                pi.setStatus("READY");
                intents.save(pi);
                String ext = "instant-" + pi.getOrderNo();
                long id = "SUBSCRIPTION".equals(pi.getKind()) ? startSubscription(pi, ext, null, null).getId() : fulfill(pi, ext);
                done(pi, ext, "즉시 승인(개발)", id);
            } else {
                pi.setMode("SUBSCRIPTION".equals(r.kind()) ? "BILLING" : "PAYMENT");
                pi.setProvider(gateway.provider());
                pi.setStatus("READY");
                intents.save(pi);
            }
            return view(pi);
        });
    }

    /** 결제 전 검사·금액(이행 때 같은 규칙으로 다시 계산해 대조한다) */
    Quote quote(long uid, String kind, Payload p) {
        return switch (kind) {
            case "SUBSCRIPTION" -> {
                if (p.plan() == null || "FREE".equals(p.plan())) throw ApiException.invalid("요금제를 골라 주세요");
                PlanCatalog.Plan plan;
                try { plan = PlanCatalog.of(p.plan()); } catch (IllegalArgumentException e) { throw ApiException.invalid(e.getMessage()); }
                if (!"MONTHLY".equals(p.period()) && !"YEARLY".equals(p.period())) throw ApiException.invalid("결제 주기는 MONTHLY 또는 YEARLY예요");
                Subscription cur = subs.findByUserId(uid).orElse(null);
                if (cur != null && cur.entitled(Instant.now())) {
                    if (!"WEB_PG".equals(cur.getChannel())) throw ApiException.conflict("앱에서 구독 중이에요. 이중 결제를 막기 위해 앱 구독을 먼저 해지해 주세요");
                    if (cur.getPlan().equals(p.plan()) && cur.isWillRenew()) throw ApiException.conflict("이미 이용 중인 요금제예요");
                }
                yield new Quote("솥담 " + plan.name() + ("YEARLY".equals(p.period()) ? " 연간" : " 월간") + " 구독", PlanCatalog.price(p.plan(), p.period()));
            }
            case "RECIPE", "CLASS", "TIP" -> {
                if (p.targetId() == null) throw ApiException.invalid("targetId가 필요해요");
                var pr = billing.price(uid, kind, p.targetId(), p.amountKrw());
                yield new Quote(pr.title(), pr.gross());
            }
            case "ORDER" -> {
                var q = commerce.quote(uid, p.items(), p.couponIds());
                yield new Quote(q.orderName(), q.amountKrw());
            }
            case "LIVE" -> {
                var q = lives.quote(uid, p.liveId());
                yield new Quote(q.orderName(), q.amount());
            }
            case "SPONSORSHIP" -> {
                var q = sponsors.quote(uid, p.applicationId());
                yield new Quote(q.orderName(), q.amount());
            }
            case "BOOKING" -> {
                if (p.experienceId() == null || p.slotId() == null || p.people() == null) throw ApiException.invalid("체험·시간·인원이 필요해요");
                var q = experiences.quote(uid, p.experienceId(), p.slotId(), p.people());
                yield new Quote(q.orderName(), q.amountKrw());
            }
            case "PARTNER_PRO" -> {
                var prof = profiles.findById(uid).orElseThrow(() -> ApiException.forbidden("크리에이터·사업자만 가입할 수 있어요"));
                if (prof.isPartnerPro()) throw ApiException.conflict("이미 파트너 프로예요");
                yield new Quote("솥담 파트너 프로 1개월", PARTNER_PRO_SUPPLY_KRW + Math.round(PARTNER_PRO_SUPPLY_KRW * 0.1));
            }
            case "JOB_POST", "HIRING_PLAN", "TEAM_SEATS", "API_PLAN" -> {
                var q = b2b.quote(uid, kind, p.jobId(), p.seats(), p.months(), p.plan());
                yield new Quote(q.orderName(), q.amount());
            }
            default -> throw ApiException.invalid("알 수 없는 결제 종류예요: " + kind);
        };
    }

    // ───────── 2. 결제 페이지 ─────────

    public View get(String orderNo, String token) {
        return tx.execute(st -> {
            PaymentIntent pi = intents.findByOrderNo(orderNo).orElseThrow(() -> ApiException.notFound("결제"));
            authorize(pi, token);
            if ("READY".equals(pi.getStatus()) && Instant.now().isAfter(pi.getExpiresAt())) pi.setStatus("EXPIRED");
            return view(pi);
        });
    }

    // ───────── 3. 승인 ─────────

    public View confirm(String orderNo, String paymentKey, long amount, String token) {
        if (paymentKey == null || paymentKey.isBlank()) throw ApiException.invalid("paymentKey가 필요해요");
        AtomicReference<PgGateway.Approval> approved = new AtomicReference<>();
        try {
            return tx.execute(st -> {
                PaymentIntent pi = intents.lockByOrderNo(orderNo).orElseThrow(() -> ApiException.notFound("결제"));
                authorize(pi, token);
                if ("DONE".equals(pi.getStatus())) {
                    if (!paymentKey.equals(pi.getPaymentKey())) throw ApiException.conflict("이미 다른 결제로 완료된 주문이에요");
                    return view(pi); // 새로고침·중복 호출
                }
                requireReady(pi, "PAYMENT");
                if (amount != pi.getAmount()) throw paymentFailed("결제 금액이 주문 금액과 달라요");
                long resultId = fulfill(pi, paymentKey);
                PgGateway.Approval a = gateway.confirm(paymentKey, orderNo, pi.getAmount());
                approved.set(a);
                if (!"DONE".equals(a.status()) || a.totalAmount() != pi.getAmount()) throw paymentFailed("결제사 승인 결과가 주문과 달라요");
                done(pi, paymentKey, a.method(), resultId);
                return view(pi);
            });
        } catch (RuntimeException e) {
            compensate(approved.get(), orderNo, e);
            throw translate(e);
        }
    }

    public View confirmBilling(String orderNo, String authKey, String customerKey, String token) {
        if (authKey == null || authKey.isBlank()) throw ApiException.invalid("authKey가 필요해요");
        AtomicReference<PgGateway.Approval> approved = new AtomicReference<>();
        try {
            return tx.execute(st -> {
                PaymentIntent pi = intents.lockByOrderNo(orderNo).orElseThrow(() -> ApiException.notFound("결제"));
                authorize(pi, token);
                if ("DONE".equals(pi.getStatus())) return view(pi);
                requireReady(pi, "BILLING");
                if (!pi.getCustomerKey().equals(customerKey)) throw paymentFailed("고객 키가 주문과 달라요");
                quote(pi.getUserId(), "SUBSCRIPTION", Json.read(pi.getPayload(), Payload.class)); // 그사이 다른 구독이 생겼는지 다시 확인
                String billingKey = gateway.issueBillingKey(authKey, customerKey);
                PgGateway.Approval a = gateway.chargeBilling(billingKey, customerKey, orderNo, pi.getAmount(), pi.getOrderName());
                approved.set(a);
                if (!"DONE".equals(a.status()) || a.totalAmount() != pi.getAmount()) throw paymentFailed("결제사 승인 결과가 주문과 달라요");
                Purchase p = startSubscription(pi, a.paymentKey(), billingKey, customerKey);
                done(pi, a.paymentKey(), a.method(), p.getId());
                return view(pi);
            });
        } catch (RuntimeException e) {
            compensate(approved.get(), orderNo, e);
            throw translate(e);
        }
    }

    public View fail(String orderNo, String code, String message, String token) {
        return tx.execute(st -> {
            PaymentIntent pi = intents.lockByOrderNo(orderNo).orElseThrow(() -> ApiException.notFound("결제"));
            authorize(pi, token);
            if ("READY".equals(pi.getStatus())) {
                pi.setStatus("FAILED");
                pi.setFailReason(trim((code == null ? "" : "[" + code + "] ") + (message == null ? "결제를 끝내지 않았어요" : message)));
            }
            return view(pi);
        });
    }

    /** 이행: 결제 대상을 실제로 만든다. 금액이 의도와 다르면(그사이 가격 변경) 실패시켜 결제하지 않는다. */
    long fulfill(PaymentIntent pi, String externalId) {
        Payload p = Json.read(pi.getPayload(), Payload.class);
        long uid = pi.getUserId();
        switch (pi.getKind()) {
            case "RECIPE", "CLASS", "TIP" -> {
                Purchase pu = billing.purchase(uid, pi.getKind(), p.targetId(), p.amountKrw(), "WEB_PG", externalId);
                if (pu.getGross() != pi.getAmount()) throw ApiException.conflict("그사이 가격이 바뀌었어요. 다시 결제해 주세요");
                pu.setPaymentOrderNo(pi.getOrderNo());
                return pu.getId();
            }
            case "ORDER" -> {
                var res = commerce.order(uid, p.items(), p.attributionRecipeId(), pi.getOrderNo(), p.couponIds());
                if (res.amountKrw() != pi.getAmount()) throw ApiException.conflict("그사이 상품 가격이 바뀌었어요. 다시 주문해 주세요");
                return res.orderId();
            }
            case "BOOKING" -> {
                var res = experiences.book(uid, p.experienceId(), p.slotId(), p.people(), pi.getOrderNo());
                if (res.amountKrw() != pi.getAmount()) throw ApiException.conflict("그사이 체험 가격이 바뀌었어요. 다시 예약해 주세요");
                return res.bookingId();
            }
            case "PARTNER_PRO" -> {
                var prof = profiles.findById(uid).orElseThrow(() -> ApiException.forbidden("크리에이터·사업자만 가입할 수 있어요"));
                if (prof.isPartnerPro()) throw ApiException.conflict("이미 파트너 프로예요");
                Purchase pu = billing.businessPayment(uid, "PARTNER_PRO", PARTNER_PRO_SUPPLY_KRW, externalId, "파트너 프로 월 구독");
                if (pu.getGross() != pi.getAmount()) throw ApiException.conflict("금액이 맞지 않아요");
                pu.setPaymentOrderNo(pi.getOrderNo());
                prof.setPartnerPro(true);
                return pu.getId();
            }
            case "LIVE" -> { return lives.fulfill(uid, p.liveId(), pi.getAmount(), externalId, pi.getOrderNo()).getId(); }
            case "SPONSORSHIP" -> { return sponsors.fulfill(uid, p.applicationId(), pi.getAmount(), externalId, pi.getOrderNo()).getId(); }
            case "JOB_POST", "HIRING_PLAN", "TEAM_SEATS", "API_PLAN" ->
                    { return b2b.fulfill(uid, pi.getKind(), p.jobId(), p.seats(), p.months(), p.plan(), pi.getAmount(), externalId, pi.getOrderNo()).getId(); }
            default -> throw ApiException.invalid("이 결제는 자동결제(카드 등록)로 진행해요");
        }
    }

    /** 웹 구독 시작. 같은 요금제·주기를 다시 결제하면 남은 기간 뒤에 이어 붙인다. */
    Purchase startSubscription(PaymentIntent pi, String paymentKey, String billingKey, String customerKey) {
        Payload p = Json.read(pi.getPayload(), Payload.class);
        long uid = pi.getUserId();
        Instant now = Instant.now();
        Subscription before = subs.findByUserId(uid).orElse(null);
        Instant carry = before != null && before.entitled(now) && p.plan().equals(before.getPlan()) && p.period().equals(before.getBillingPeriod())
                ? before.getCurrentPeriodEnd() : null;
        Purchase pu = billing.recordSubscriptionPayment(uid, p.plan(), p.period(), "WEB_PG", pi.getAmount(), paymentKey, now);
        pu.setPaymentOrderNo(pi.getOrderNo());
        Subscription s = subs.findByUserId(uid).orElseThrow();
        if (carry != null) s.setCurrentPeriodEnd(plusPeriod(carry, p.period()));
        if (billingKey != null) { s.setBillingKey(billingKey); s.setCustomerKey(customerKey); }
        s.setRenewalFailures(0);
        return pu;
    }

    // ───────── 4. 취소·환불 ─────────

    /** 운영자 취소: 원장 역분개·수익 회수·재고/좌석 복구 → PG 취소. PG 취소가 실패하면 모두 롤백 */
    public View cancel(String orderNo, String reason) {
        if (reason == null || reason.isBlank()) throw ApiException.invalid("취소 사유를 적어 주세요");
        try {
            return tx.execute(st -> {
                PaymentIntent pi = intents.lockByOrderNo(orderNo).orElseThrow(() -> ApiException.notFound("결제"));
                if (!"DONE".equals(pi.getStatus())) throw ApiException.conflict("완료된 결제만 취소할 수 있어요");
                reverse(pi, reason);
                if (!"INSTANT".equals(pi.getMode())) gateway.cancel(pi.getPaymentKey(), trim(reason));
                markCanceled(pi, reason);
                return view(pi);
            });
        } catch (RuntimeException e) {
            throw translate(e);
        }
    }

    /** PG 쪽에서 취소된 결제(토스 웹훅). 웹훅 본문을 믿지 않고 결제 조회로 상태를 다시 확인한다. */
    public boolean onPgCanceled(String paymentKey) {
        PaymentIntent found = intents.findFirstByPaymentKey(paymentKey).orElse(null);
        if (found == null || !"DONE".equals(found.getStatus())) return false;
        PgGateway.Approval a = gateway.get(paymentKey);
        if ("PARTIAL_CANCELED".equals(a.status())) { log.warn("부분 취소는 운영자가 확인해야 해요: {}", found.getOrderNo()); return false; }
        if (!"CANCELED".equals(a.status())) return false;
        return Boolean.TRUE.equals(tx.execute(st -> {
            PaymentIntent pi = intents.lockByOrderNo(found.getOrderNo()).orElseThrow();
            if (!"DONE".equals(pi.getStatus())) return false;
            reverse(pi, "결제사 취소");
            markCanceled(pi, "결제사 취소");
            return true;
        }));
    }

    private void reverse(PaymentIntent pi, String reason) {
        switch (pi.getKind()) {
            case "ORDER" -> commerce.cancelByPaymentOrderNo(pi.getOrderNo(), Json.read(pi.getPayload(), Payload.class).items(), reason);
            case "BOOKING" -> experiences.cancelByPaymentOrderNo(pi.getOrderNo(), reason);
            default -> {
                Purchase pu = purchases.findById(pi.getResultId()).orElseThrow(() -> ApiException.notFound("구매"));
                if (com.sotdam.api.b2b.B2bCheckout.handles(pi.getKind())) { b2b.reverse(pu, reason); return; }
                if ("LIVE".equals(pi.getKind())) { lives.reverse(pu, reason); return; }
                if ("SPONSORSHIP".equals(pi.getKind())) { sponsors.reverse(pu, reason); return; }
                billing.refund(pu, reason);
                if ("PARTNER_PRO".equals(pi.getKind())) profiles.findById(pi.getUserId()).ifPresent(p -> p.setPartnerPro(false));
                if ("SUBSCRIPTION".equals(pi.getKind())) subs.findByUserId(pi.getUserId()).ifPresent(s -> { s.setBillingKey(null); s.setWillRenew(false); });
            }
        }
    }

    private void markCanceled(PaymentIntent pi, String reason) {
        pi.setStatus("CANCELED");
        pi.setCanceledAt(Instant.now());
        pi.setFailReason(trim("취소: " + reason));
        notifications.notify(pi.getUserId(), "PAYMENT_CANCELED", "결제가 취소됐어요", null, "{name} · {amount}원 · {reason}",
                NotificationService.p("name", pi.getOrderName(), "amount", pi.getAmount(), "reason", reason), "/me/payments");
    }

    // ───────── 5. 웹 구독 자동 갱신 ─────────

    @Scheduled(cron = "0 0 3 * * *", zone = "Asia/Seoul")
    public void scheduledRenewals() { runRenewals(Instant.now()); }

    /** 기간이 24시간 안에 끝나는 웹 구독을 갱신 결제한다. 돌려준 값 = 처리한 구독 수 */
    public int runRenewals(Instant now) {
        List<Long> ids = tx.execute(st -> subs.dueForRenewal(now.plus(Duration.ofDays(1))).stream().map(Subscription::getId).toList());
        int handled = 0;
        for (Long id : ids) {
            try { if (Boolean.TRUE.equals(txNew.execute(st -> renewOne(id, now)))) handled++; }
            catch (RuntimeException e) { log.error("구독 갱신 오류 sub={}", id, e); }
        }
        return handled;
    }

    private boolean renewOne(long subId, Instant now) {
        Subscription s = subs.findById(subId).orElseThrow();
        if ("PAUSED".equals(s.getStatus()) && s.getPausedUntil() != null && s.getPausedUntil().isAfter(now)) return false;
        long amount = PlanCatalog.price(s.getPlan(), s.getBillingPeriod());
        String name = "솥담 " + PlanCatalog.of(s.getPlan()).name() + ("YEARLY".equals(s.getBillingPeriod()) ? " 연간" : " 월간") + " 구독 갱신";
        PaymentIntent pi = new PaymentIntent();
        pi.setOrderNo(newOrderNo()); pi.setUserId(s.getUserId()); pi.setKind("SUBSCRIPTION");
        pi.setPayload(Json.write(new Payload(s.getPlan(), s.getBillingPeriod(), null, null, null, null, null, null, null, null, null, null, null, null, null)));
        pi.setOrderName(name); pi.setAmount(amount); pi.setMode("BILLING"); pi.setProvider(gateway.provider());
        pi.setCustomerKey(s.getCustomerKey()); pi.setStatus("READY"); pi.setExpiresAt(now.plus(Duration.ofMinutes(ttlMinutes)));
        intents.save(pi);
        PgGateway.Approval a;
        try {
            a = gateway.chargeBilling(s.getBillingKey(), s.getCustomerKey(), pi.getOrderNo(), amount, name);
            if (!"DONE".equals(a.status()) || a.totalAmount() != amount) throw new PgGateway.PgException("MISMATCH", "결제 결과가 맞지 않아요");
        } catch (PgGateway.PgException e) {
            pi.setStatus("FAILED");
            pi.setFailReason(trim("[" + e.code() + "] " + e.getMessage()));
            s.setRenewalFailures(s.getRenewalFailures() + 1);
            if (s.getRenewalFailures() >= 3) {
                s.setStatus("EXPIRED"); s.setWillRenew(false); s.setCurrentPeriodEnd(now);
                notifications.notify(s.getUserId(), "SUBSCRIPTION_RENEWAL_FAILED", "구독이 끝났어요", null,
                        "결제가 3번 실패해 구독을 멈췄어요. 카드를 다시 등록하면 이어서 쓸 수 있어요", null, "/me");
            } else {
                Instant base = s.getCurrentPeriodEnd() != null && s.getCurrentPeriodEnd().isAfter(now) ? s.getCurrentPeriodEnd() : now;
                s.setStatus("GRACE");
                s.setCurrentPeriodEnd(base.plus(Duration.ofDays(1))); // 하루 유예(계속 이용 가능)
                notifications.notify(s.getUserId(), "SUBSCRIPTION_RENEWAL_FAILED", "구독 결제가 실패했어요", null,
                        "{error} · 내일 다시 시도해요({count}/3)", NotificationService.p("error", e.getMessage(), "count", s.getRenewalFailures()), "/me");
            }
            return true;
        }
        boolean resumed = "PAUSED".equals(s.getStatus());
        Instant base = !resumed && s.getCurrentPeriodEnd() != null && s.getCurrentPeriodEnd().isAfter(now) ? s.getCurrentPeriodEnd() : now;
        String billingKey = s.getBillingKey(), customerKey = s.getCustomerKey(), period = s.getBillingPeriod();
        Purchase pu = billing.recordSubscriptionPayment(s.getUserId(), s.getPlan(), period, "WEB_PG", amount, a.paymentKey(), now);
        pu.setPaymentOrderNo(pi.getOrderNo());
        s.setCurrentPeriodEnd(plusPeriod(base, period));
        s.setBillingKey(billingKey); s.setCustomerKey(customerKey); s.setRenewalFailures(0);
        done(pi, a.paymentKey(), a.method(), pu.getId());
        notifications.notify(s.getUserId(), "SUBSCRIPTION_RENEWED", "구독이 갱신됐어요", null, "{name} · {amount}원", NotificationService.p("name", name, "amount", amount), "/me/payments");
        return true;
    }

    // ───────── 조회 ─────────

    public List<View> mine(long uid) {
        return tx.execute(st -> intents.findTop50ByUserIdOrderByCreatedAtDesc(uid).stream().map(this::view).toList());
    }

    public record AdminPage(List<AdminView> items, int page, int size, long total) {}

    public AdminPage adminList(String status, int page) {
        return tx.execute(st -> {
            var pr = PageRequest.of(Math.max(page, 0), 30);
            var pg = status == null || status.isBlank() ? intents.findAllByOrderByCreatedAtDesc(pr) : intents.findByStatusOrderByCreatedAtDesc(status, pr);
            return new AdminPage(pg.map(pi -> new AdminView(pi.getOrderNo(), pi.getKind(), pi.getOrderName(), pi.getAmount(), pi.getStatus(), pi.getMode(),
                    pi.getProvider(), pi.getResultId(), pi.getFailReason(), pi.getCreatedAt().toString(), pi.getExpiresAt().toString(), pi.getUserId(),
                    pi.getPaymentKey(), pi.getMethod(), pi.getCustomerKey())).getContent(), pg.getNumber(), pg.getSize(), pg.getTotalElements());
        });
    }

    // ───────── 내부 ─────────

    private void authorize(PaymentIntent pi, String token) {
        Long uid = CurrentUser.idOptional().orElse(null);
        if (uid != null && uid.equals(pi.getUserId())) return;
        if (tokens.valid(token, pi.getOrderNo(), pi.getUserId())) return;
        if (uid == null) throw ApiException.unauthorized();
        throw ApiException.forbidden("내 결제가 아니에요");
    }

    private void requireReady(PaymentIntent pi, String mode) {
        if (!"READY".equals(pi.getStatus())) throw new ApiException(HttpStatus.CONFLICT, "NOT_READY", "진행할 수 없는 결제예요(" + pi.getStatus() + ")");
        if (Instant.now().isAfter(pi.getExpiresAt())) throw new ApiException(HttpStatus.CONFLICT, "EXPIRED", "결제 시간이 지났어요. 다시 시작해 주세요");
        if (!mode.equals(pi.getMode())) throw ApiException.invalid("결제 방식이 맞지 않아요");
    }

    private void done(PaymentIntent pi, String paymentKey, String method, long resultId) {
        pi.setStatus("DONE"); pi.setPaymentKey(paymentKey); pi.setMethod(method); pi.setResultId(resultId); pi.setApprovedAt(Instant.now());
    }

    /** 실패 처리: 승인까지 됐는데 저장이 실패했으면 PG 결제를 취소하고, 의도를 FAILED/EXPIRED로 남긴다 */
    private void compensate(PgGateway.Approval approved, String orderNo, RuntimeException cause) {
        if (approved != null) {
            try {
                gateway.cancel(approved.paymentKey(), "주문 처리 실패 자동 취소");
                log.warn("승인 후 처리 실패 → 자동 취소 {}", orderNo, cause);
            } catch (RuntimeException ce) {
                log.error("자동 취소 실패 — 수동 확인 필요 orderNo={} paymentKey={}", orderNo, approved.paymentKey(), ce);
            }
        }
        if (cause instanceof ApiException ae && (ae.status() == HttpStatus.FORBIDDEN || ae.status() == HttpStatus.UNAUTHORIZED
                || ae.status() == HttpStatus.NOT_FOUND || "NOT_READY".equals(ae.code()))) return;
        String reason = cause instanceof PgGateway.PgException pe ? "[" + pe.code() + "] " + pe.getMessage() : cause.getMessage();
        boolean expired = cause instanceof ApiException ae && "EXPIRED".equals(ae.code());
        try {
            txNew.executeWithoutResult(st -> intents.lockByOrderNo(orderNo).filter(pi -> "READY".equals(pi.getStatus())).ifPresent(pi -> {
                pi.setStatus(expired ? "EXPIRED" : "FAILED");
                pi.setFailReason(trim(reason));
            }));
        } catch (RuntimeException e) {
            log.warn("결제 실패 기록 실패 {}", orderNo, e);
        }
    }

    private static RuntimeException translate(RuntimeException e) {
        if (e instanceof PgGateway.PgException pe) return paymentFailed(pe.getMessage() + " (" + pe.code() + ")");
        return e;
    }

    private View view(PaymentIntent pi) {
        boolean app = "app".equals(pi.getReturnTo());
        String t = tokens.issue(pi.getOrderNo(), pi.getUserId(), pi.getExpiresAt().plus(Duration.ofMinutes(90)));
        String q = "orderNo=" + pi.getOrderNo() + "&t=" + t + (app ? "&r=app" : "");
        String success = webBase + "/checkout/success?" + ("BILLING".equals(pi.getMode()) ? "mode=billing&" : "") + q;
        return new View(pi.getOrderNo(), pi.getKind(), pi.getOrderName(), pi.getAmount(), pi.getStatus(), pi.getMode(), pi.getProvider(),
                "TOSS".equals(pi.getProvider()) ? gateway.clientKey() : null, pi.getCustomerKey(),
                webBase + "/checkout/" + pi.getOrderNo() + "?t=" + t + (app ? "&r=app" : ""), t, success, webBase + "/checkout/fail?" + q,
                app ? "sotdam://checkout-result?orderNo=" + pi.getOrderNo() + "&status=" + pi.getStatus() : null,
                pi.getResultId(), pi.getExpiresAt().toString(), pi.getFailReason(), pi.getCreatedAt().toString());
    }

    static Instant plusPeriod(Instant from, String period) {
        var z = from.atZone(Months.KST);
        return ("YEARLY".equals(period) ? z.plusYears(1) : z.plusMonths(1)).toInstant();
    }

    /** 토스 orderId 규칙(영문·숫자·-_ 6~64자) */
    static String newOrderNo() {
        String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder sb = new StringBuilder("SD").append(ORDER_TS.format(Instant.now())).append('-');
        for (int i = 0; i < 10; i++) sb.append(alphabet.charAt(RND.nextInt(alphabet.length())));
        return sb.toString();
    }

    private static String trim(String s) { return s == null ? null : s.length() > 480 ? s.substring(0, 480) : s; }
}
