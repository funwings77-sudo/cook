package com.sotdam.api.payment;

import java.time.Instant;

/** 결제대행(PG) 추상화. 운영: 토스페이먼츠, 개발(키 없음): DevGateway */
public interface PgGateway {
    record Approval(String paymentKey, String status, String method, long totalAmount, Instant approvedAt) {}

    class PgException extends RuntimeException {
        private final String code;
        public PgException(String code, String message) { super(message); this.code = code; }
        public String code() { return code; }
    }

    String provider();
    String clientKey();
    /** 결제창 인증 결과를 최종 승인 */
    Approval confirm(String paymentKey, String orderNo, long amount);
    void cancel(String paymentKey, String reason);
    Approval get(String paymentKey);
    /** 자동결제: 카드 등록 인증(authKey) → 빌링키 */
    String issueBillingKey(String authKey, String customerKey);
    Approval chargeBilling(String billingKey, String customerKey, String orderNo, long amount, String orderName);
}
