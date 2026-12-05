package com.sotdam.api.payment;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

/** 웹 결제 의도. 결제창을 열기 전에 금액·대상을 서버가 확정해 두고, 승인 때 금액이 같은지 대조한다(위변조 방지). */
@Entity
@Table(name = "payment_intents")
@Getter
@Setter
public class PaymentIntent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String orderNo;
    private Long userId;
    private String kind;
    private String payload;
    private String orderName;
    private long amount;
    private String mode;      // INSTANT | PAYMENT | BILLING
    private String provider;  // DEV | TOSS
    private String customerKey;
    private String returnTo = "web";
    private String status;    // READY | DONE | FAILED | CANCELED | EXPIRED
    private String paymentKey;
    private String method;
    private Long resultId;
    private String failReason;
    private Instant createdAt = Instant.now();
    private Instant expiresAt;
    private Instant approvedAt;
    private Instant canceledAt;

    public interface Repo extends JpaRepository<PaymentIntent, Long> {
        Optional<PaymentIntent> findByOrderNo(String orderNo);
        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select p from PaymentIntent p where p.orderNo = :orderNo")
        Optional<PaymentIntent> lockByOrderNo(String orderNo);
        Optional<PaymentIntent> findFirstByPaymentKey(String paymentKey);
        List<PaymentIntent> findTop50ByUserIdOrderByCreatedAtDesc(Long userId);
        Page<PaymentIntent> findAllByOrderByCreatedAtDesc(Pageable p);
        Page<PaymentIntent> findByStatusOrderByCreatedAtDesc(String status, Pageable p);
    }
}
