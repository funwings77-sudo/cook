package com.sotdam.api.payment;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 키 없는 개발용 PG. 실제로 청구하지 않는다. 웹 결제 페이지의 '테스트 결제' 버튼이 dev_ 로 시작하는 paymentKey로 승인을 요청한다.
 * 테스트에서 실패·취소 상황을 만들 수 있도록 스위치를 둔다.
 */
public class DevGateway implements PgGateway {
    public final AtomicBoolean failNextCharge = new AtomicBoolean(false);
    private final Set<String> canceled = ConcurrentHashMap.newKeySet();

    @Override public String provider() { return "DEV"; }
    @Override public String clientKey() { return null; }

    @Override
    public Approval confirm(String paymentKey, String orderNo, long amount) {
        if (paymentKey == null || !paymentKey.startsWith("dev_")) throw new PgException("INVALID_PAYMENT_KEY", "개발 모드 결제 키가 아니에요");
        return new Approval(paymentKey, "DONE", "테스트", amount, Instant.now());
    }

    @Override public void cancel(String paymentKey, String reason) { canceled.add(paymentKey); }

    @Override
    public Approval get(String paymentKey) {
        return new Approval(paymentKey, canceled.contains(paymentKey) ? "CANCELED" : "DONE", "테스트", 0, Instant.now());
    }

    /** 테스트용: PG 쪽에서 취소된 것으로 표시(웹훅 시나리오) */
    public void markCanceledAtPg(String paymentKey) { canceled.add(paymentKey); }

    @Override
    public String issueBillingKey(String authKey, String customerKey) {
        if (authKey == null || !authKey.startsWith("dev_auth")) throw new PgException("INVALID_AUTH_KEY", "개발 모드 카드 등록 키가 아니에요");
        return "dev_bk_" + UUID.randomUUID();
    }

    @Override
    public Approval chargeBilling(String billingKey, String customerKey, String orderNo, long amount, String orderName) {
        if (failNextCharge.getAndSet(false)) throw new PgException("REJECT_CARD_PAYMENT", "카드 결제가 거절됐어요(테스트)");
        return new Approval("dev_" + UUID.randomUUID(), "DONE", "카드(테스트)", amount, Instant.now());
    }
}
