package com.sotdam.api.billing;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {
    Optional<Subscription> findByUserId(Long userId);
    List<Subscription> findByStatusIn(List<String> statuses);

    /** 웹 자동결제 갱신 대상: 기간이 곧 끝나고 자동 갱신 중인 구독 */
    @org.springframework.data.jpa.repository.Query("select s from Subscription s where s.channel = 'WEB_PG' and s.billingKey is not null and s.willRenew = true " +
            "and s.status in ('ACTIVE', 'GRACE', 'PAUSED') and s.currentPeriodEnd <= :until")
    List<Subscription> dueForRenewal(java.time.Instant until);
}
