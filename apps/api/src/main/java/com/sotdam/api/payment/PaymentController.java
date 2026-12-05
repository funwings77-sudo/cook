package com.sotdam.api.payment;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1")
public class PaymentController {
    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);
    private final PaymentService payments;

    public PaymentController(PaymentService payments) { this.payments = payments; }

    @PostMapping("/payments/checkout")
    public PaymentService.View checkout(@RequestBody PaymentService.CheckoutRequest r) { return payments.checkout(CurrentUser.id(), r); }

    @GetMapping("/payments/{orderNo}")
    public PaymentService.View get(@PathVariable String orderNo, @RequestParam(required = false) String t) { return payments.get(orderNo, t); }

    public record ConfirmBody(String orderNo, String paymentKey, Long amount, String t) {}

    @PostMapping("/payments/confirm")
    public PaymentService.View confirm(@RequestBody ConfirmBody b) {
        if (b.amount() == null) throw ApiException.invalid("amount가 필요해요");
        return payments.confirm(b.orderNo(), b.paymentKey(), b.amount(), b.t());
    }

    public record BillingBody(String orderNo, String authKey, String customerKey, String t) {}

    @PostMapping("/payments/billing/confirm")
    public PaymentService.View confirmBilling(@RequestBody BillingBody b) { return payments.confirmBilling(b.orderNo(), b.authKey(), b.customerKey(), b.t()); }

    public record FailBody(String code, String message, String t) {}

    @PostMapping("/payments/{orderNo}/fail")
    public PaymentService.View fail(@PathVariable String orderNo, @RequestBody(required = false) FailBody b) {
        return payments.fail(orderNo, b == null ? null : b.code(), b == null ? null : b.message(), b == null ? null : b.t());
    }

    @GetMapping("/me/payments")
    public List<PaymentService.View> mine() { return payments.mine(CurrentUser.id()); }

    @GetMapping("/master/payments")
    public PaymentService.AdminPage adminList(@RequestParam(required = false) String status, @RequestParam(defaultValue = "0") int page) {
        return payments.adminList(status, page);
    }

    public record CancelBody(String reason) {}

    @PostMapping("/master/payments/{orderNo}/cancel")
    public PaymentService.View cancel(@PathVariable String orderNo, @RequestBody CancelBody b) {
        return payments.cancel(orderNo, b == null ? null : b.reason());
    }

    /**
     * 토스페이먼츠 웹훅(PAYMENT_STATUS_CHANGED). 본문은 위조될 수 있으므로 paymentKey만 꺼내고,
     * 실제 상태는 서버가 토스 결제 조회 API로 다시 확인한다. 재전송 폭주를 막으려고 언제나 200을 돌려준다.
     */
    @PostMapping("/billing/webhooks/toss")
    public ResponseEntity<Void> tossWebhook(@RequestBody String raw) {
        try {
            JsonNode data = Json.MAPPER.readTree(raw).path("data");
            String paymentKey = data.path("paymentKey").asText(null);
            String status = data.path("status").asText("");
            if (paymentKey != null && (status.equals("CANCELED") || status.equals("PARTIAL_CANCELED"))) payments.onPgCanceled(paymentKey);
        } catch (Exception e) {
            log.warn("토스 웹훅 처리 실패: {}", e.toString());
        }
        return ResponseEntity.ok().build();
    }
}
