package com.sotdam.api.billing;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.sotdam.api.common.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * 결제 웹훅.
 *  - RevenueCat: 앱스토어·구글플레이 구독/단품. app_user_id = 우리 사용자 id(앱이 로그인 시 Purchases.logIn 으로 지정)
 *    상품 ID: sotdam_{plus|family|master}_{monthly|yearly}, 단품은 가격 단계 sotdam_{recipe|class|tip}_{원}
 *  - PG: 웹 결제 취소·환불
 * 인증: Authorization: Bearer {공유 비밀} (상수 시간 비교). 같은 transaction_id 재전송은 멱등 처리.
 */
@RestController
@RequestMapping("/api/v1/billing/webhooks")
public class WebhookController {
    private static final Logger log = LoggerFactory.getLogger(WebhookController.class);
    private final BillingService billing;
    private final PurchaseRepository purchases;
    private final SubscriptionRepository subs;
    private final StorePurchaseService storePurchases;
    private final String rcSecret;
    private final String pgSecret;

    public WebhookController(BillingService billing, PurchaseRepository purchases, SubscriptionRepository subs, StorePurchaseService storePurchases,
                             @Value("${sotdam.webhooks.revenuecat-secret}") String rcSecret, @Value("${sotdam.webhooks.pg-secret}") String pgSecret) {
        this.billing = billing;
        this.purchases = purchases;
        this.subs = subs;
        this.storePurchases = storePurchases;
        this.rcSecret = rcSecret;
        this.pgSecret = pgSecret;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RcEvent(String type, @JsonProperty("app_user_id") String appUserId, @JsonProperty("product_id") String productId,
                          String store, @JsonProperty("price_in_purchased_currency") Double price, String currency,
                          @JsonProperty("purchased_at_ms") Long purchasedAtMs, @JsonProperty("expiration_at_ms") Long expirationAtMs,
                          @JsonProperty("transaction_id") String transactionId, @JsonProperty("period_type") String periodType,
                          @JsonProperty("cancel_reason") String cancelReason, String environment) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RcBody(RcEvent event) {}

    @PostMapping("/revenuecat")
    @Transactional
    public ResponseEntity<Void> revenuecat(@RequestHeader(value = "Authorization", required = false) String auth, @RequestBody RcBody body) {
        verify(auth, rcSecret);
        RcEvent e = body.event();
        if (e == null || e.appUserId() == null || !e.appUserId().matches("\\d+")) return ResponseEntity.ok().build(); // 익명 사용자 이벤트는 무시
        long userId = Long.parseLong(e.appUserId());
        String channel = "PLAY_STORE".equals(e.store()) ? "GOOGLE" : "APPLE";
        Instant paidAt = e.purchasedAtMs() == null ? Instant.now() : Instant.ofEpochMilli(e.purchasedAtMs());
        Instant expires = e.expirationAtMs() == null ? null : Instant.ofEpochMilli(e.expirationAtMs());
        if (e.currency() != null && !"KRW".equals(e.currency())) {
            log.warn("KRW 이외 통화는 아직 정산하지 않아요: {} {}", e.currency(), e.transactionId());
            return ResponseEntity.ok().build();
        }
        switch (e.type()) {
            case "INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE" -> {
                String[] pp = PlanCatalog.fromProductId(e.productId());
                if ("TRIAL".equals(e.periodType()) || e.price() == null || e.price() <= 0) {
                    billing.applySubscription(userId, pp[0], pp[1], channel, "TRIAL", expires, true, e.transactionId());
                } else {
                    billing.recordSubscriptionPayment(userId, pp[0], pp[1], channel, Math.round(e.price()), e.transactionId(), paidAt);
                    if (expires != null) subs.findByUserId(userId).ifPresent(s -> s.setCurrentPeriodEnd(expires));
                }
            }
            case "NON_RENEWING_PURCHASE" -> storePurchases.recordWebhookReceipt(userId, channel, e.productId(), e.transactionId(),
                    e.price() == null ? null : Math.round(e.price()), paidAt); // 앱의 POST /purchases 가 대상과 짝지어 확정
            case "UNCANCELLATION" -> subs.findByUserId(userId).ifPresent(s -> { s.setWillRenew(true); s.setStatus("ACTIVE"); });
            case "CANCELLATION" -> {
                if ("CUSTOMER_SUPPORT".equals(e.cancelReason())) { // 스토어 환불
                    purchases.findByChannelAndExternalId(channel, e.transactionId()).ifPresent(p -> billing.refund(p, "스토어 환불"));
                } else {
                    subs.findByUserId(userId).ifPresent(s -> { s.setWillRenew(false); s.setStatus("CANCELED"); });
                }
            }
            case "BILLING_ISSUE" -> subs.findByUserId(userId).ifPresent(s -> s.setStatus("GRACE"));
            case "SUBSCRIPTION_PAUSED" -> subs.findByUserId(userId).ifPresent(s -> s.setStatus("PAUSED"));
            case "EXPIRATION" -> subs.findByUserId(userId).ifPresent(s -> { s.setStatus("EXPIRED"); s.setWillRenew(false); });
            default -> log.info("처리하지 않는 RevenueCat 이벤트: {}", e.type());
        }
        return ResponseEntity.ok().build();
    }

    public record PgBody(String type, String paymentKey, String reason) {}

    @PostMapping("/pg")
    @Transactional
    public ResponseEntity<Void> pg(@RequestHeader(value = "Authorization", required = false) String auth, @RequestBody PgBody b) {
        verify(auth, pgSecret);
        if ("PAYMENT_CANCELED".equals(b.type())) {
            purchases.findByChannelAndExternalId("WEB_PG", b.paymentKey()).ifPresent(p -> billing.refund(p, b.reason() == null ? "PG 취소" : b.reason()));
        }
        return ResponseEntity.ok().build();
    }

    private static void verify(String header, String secret) {
        String expected = "Bearer " + secret;
        if (header == null || !MessageDigest.isEqual(header.getBytes(StandardCharsets.UTF_8), expected.getBytes(StandardCharsets.UTF_8)))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "웹훅 인증 실패");
    }
}
