package com.sotdam.api.billing;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

/** 앱스토어 단품 거래 영수증. 웹훅(WEBHOOK)·RevenueCat REST(REST)·개발 신뢰(DEV)로 확인된 것만 저장한다. */
@Entity
@Table(name = "store_receipts")
@Getter
@Setter
public class StoreReceipt {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String channel;
    private String transactionId;
    private Long userId;
    private String productId;
    private long amount;
    private Instant purchasedAt;
    private String verifiedBy;
    private Long purchaseId;
    private Instant createdAt = Instant.now();

    public interface Repo extends JpaRepository<StoreReceipt, Long> {
        Optional<StoreReceipt> findByChannelAndTransactionId(String channel, String transactionId);
    }
}
