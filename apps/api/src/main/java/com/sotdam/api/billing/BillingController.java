package com.sotdam.api.billing;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.security.CurrentUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class BillingController {
    private final BillingService billing;
    private final SubscriptionRepository subs;
    private final boolean instantCheckout;
    private final StorePurchaseService storePurchases;

    public BillingController(BillingService billing, SubscriptionRepository subs, @Value("${sotdam.billing.instant-web-checkout}") boolean instantCheckout,
                             StorePurchaseService storePurchases) {
        this.storePurchases = storePurchases;
        this.billing = billing;
        this.subs = subs;
        this.instantCheckout = instantCheckout;
    }

    @GetMapping("/billing/plans")
    public List<PlanCatalog.Plan> plans() { return PlanCatalog.ALL; }

    public record SubscriptionView(String plan, String period, String channel, String status, String currentPeriodEnd, boolean willRenew) {
        static SubscriptionView of(Subscription s) {
            if (s == null) return new SubscriptionView("FREE", null, null, "NONE", null, false);
            boolean entitled = s.entitled(Instant.now());
            String status = entitled ? s.getStatus() : ("CANCELED".equals(s.getStatus()) || "ACTIVE".equals(s.getStatus()) ? "EXPIRED" : s.getStatus());
            return new SubscriptionView(entitled ? s.getPlan() : "FREE", s.getBillingPeriod(), s.getChannel(), status,
                    s.getCurrentPeriodEnd() == null ? null : s.getCurrentPeriodEnd().toString(), s.isWillRenew());
        }
    }

    @GetMapping("/me/subscription")
    @Transactional(readOnly = true)
    public SubscriptionView mine() { return SubscriptionView.of(subs.findByUserId(CurrentUser.id()).orElse(null)); }

    public record CheckoutBody(String plan, String period) {}

    @PostMapping("/billing/web/checkout")
    public SubscriptionView checkout(@RequestBody CheckoutBody b) {
        return SubscriptionView.of(billing.webCheckout(CurrentUser.id(), b.plan(), b.period(), instantCheckout));
    }

    @PostMapping("/me/subscription/cancel")
    public SubscriptionView cancel() { return SubscriptionView.of(billing.cancel(CurrentUser.id())); }

    public record PauseBody(int months) {}

    @PostMapping("/me/subscription/pause")
    public SubscriptionView pause(@RequestBody PauseBody b) { return SubscriptionView.of(billing.pause(CurrentUser.id(), b.months())); }

    @GetMapping("/billing/store-products")
    public PlanCatalog.StoreProducts storeProducts() { return PlanCatalog.storeProducts(); }

    public record PurchaseBody(String kind, long targetId, Long amountKrw, String channel, String productId, String storeTransactionId) {}

    /**
     * 앱(Apple·Google): 스토어 결제 후 거래 확인 → 구매 확정(StorePurchaseService).
     * 웹(WEB_PG): INSTANT 개발 모드에서만 즉시 구매. 실제 웹 결제는 POST /payments/checkout.
     */
    @PostMapping("/purchases")
    public Map<String, Long> purchase(@RequestBody PurchaseBody b) {
        if ("WEB_PG".equals(b.channel())) {
            if (!instantCheckout) throw ApiException.conflict("웹 결제는 /payments/checkout 으로 시작해요");
            Purchase p = billing.purchase(CurrentUser.id(), b.kind(), b.targetId(), b.amountKrw(), "WEB_PG", null);
            return Map.of("purchaseId", p.getId());
        }
        Purchase p = storePurchases.claim(CurrentUser.id(), new StorePurchaseService.Claim(b.kind(), b.targetId(), b.amountKrw(), b.channel(), b.productId(), b.storeTransactionId()));
        return Map.of("purchaseId", p.getId());
    }
}
