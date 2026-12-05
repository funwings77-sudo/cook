package com.sotdam.api.billing;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PurchaseRepository extends JpaRepository<Purchase, Long> {
    boolean existsByUserIdAndKindAndTargetIdAndRefundedFalse(Long userId, String kind, Long targetId);
    Optional<Purchase> findByChannelAndExternalId(String channel, String externalId);
    List<Purchase> findByKindAndYmInAndRefundedFalse(String kind, List<String> yms);
    List<Purchase> findByYm(String ym);
    List<Purchase> findByKindAndYmAndRefundedFalse(String kind, String ym);
}
