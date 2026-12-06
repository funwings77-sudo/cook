package com.sotdam.api.payment;

import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class PaymentConfig {
    /**
     * 토스 키가 있으면 토스페이먼츠. 없으면 개발에서는 DevGateway(테스트 결제 버튼 · 실제 청구 없음),
     * 운영(sotdam.pg.dev-gateway=false)에서는 결제를 막는다 — 키 없이 운영하면 누구나 '테스트 결제'로 유료 기능을 열 수 있어서다.
     */
    @Bean
    PgGateway pgGateway(@Value("${sotdam.pg.toss-client-key:}") String clientKey, @Value("${sotdam.pg.toss-secret-key:}") String secretKey,
                        @Value("${sotdam.pg.toss-api-url}") String api, @Value("${sotdam.pg.dev-gateway:true}") boolean devGateway) {
        if (secretKey.isBlank() || clientKey.isBlank()) {
            if (!devGateway) {
                LoggerFactory.getLogger(PaymentConfig.class).warn("토스페이먼츠 키가 없어 결제를 막아요 (운영: sotdam.pg.dev-gateway=false)");
                return new DisabledGateway();
            }
            LoggerFactory.getLogger(PaymentConfig.class).warn("토스페이먼츠 키가 없어 DEV 결제(실제 청구 없음)로 동작해요");
            return new DevGateway();
        }
        return new TossGateway(clientKey, secretKey, api);
    }

    /** 운영인데 PG 키가 없을 때: 결제 승인 · 카드 등록을 모두 거절한다(결제 의도는 만들어져도 승인되지 않는다) */
    static final class DisabledGateway implements PgGateway {
        private static PgException off() { return new PgException("PAYMENTS_DISABLED", "지금은 결제를 받을 수 없어요"); }
        @Override public String provider() { return "DISABLED"; }
        @Override public String clientKey() { return null; }
        @Override public Approval confirm(String paymentKey, String orderNo, long amount) { throw off(); }
        @Override public void cancel(String paymentKey, String reason) { throw off(); }
        @Override public Approval get(String paymentKey) { throw off(); }
        @Override public String issueBillingKey(String authKey, String customerKey) { throw off(); }
        @Override public Approval chargeBilling(String billingKey, String customerKey, String orderNo, long amount, String orderName) { throw off(); }
    }
}
