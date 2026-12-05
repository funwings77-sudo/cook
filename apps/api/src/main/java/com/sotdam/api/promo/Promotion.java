package com.sotdam.api.promo;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

/** A2 성과형 판촉 쿠폰. 사업자가 자기 상품에만 낸다. 마스터 승인(PENDING → ACTIVE) 뒤 노출. */
@Entity
@Table(name = "promotions")
@Getter
@Setter
public class Promotion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long brandId;
    private Long productId;
    private String title;
    private long discountKrw;
    private int minQty;
    private int quantity;
    private int claimed;
    private Instant startsAt;
    private Instant endsAt;
    /** PENDING | ACTIVE | PAUSED | REJECTED | ENDED(끝난 시각이 지나면 계산으로도 ENDED) */
    private String status = "PENDING";
    private long impressions;
    private Instant createdAt = Instant.now();

    public String statusAt(Instant now) {
        if (("ACTIVE".equals(status) || "PAUSED".equals(status)) && !now.isBefore(endsAt)) return "ENDED";
        return status;
    }

    public boolean liveAt(Instant now) { return "ACTIVE".equals(statusAt(now)) && !now.isBefore(startsAt); }

    public int remaining() { return Math.max(0, quantity - claimed); }

    public interface Repo extends JpaRepository<Promotion, Long> {
        List<Promotion> findByBrandIdOrderByIdDesc(Long brandId);
        List<Promotion> findAllByOrderByIdDesc();
        List<Promotion> findByStatusOrderByIdDesc(String status);
        List<Promotion> findByStatusAndProductIdIn(String status, List<Long> productIds);
        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select p from Promotion p where p.id = :id")
        Optional<Promotion> lockById(Long id);
        @Modifying
        @Query("update Promotion p set p.impressions = p.impressions + 1 where p.id in :ids")
        int addImpression(List<Long> ids);
    }

    /** 받은 쿠폰(1인 1장). 쓰면 주문번호·주문 금액(할인 후)·할인액·성과 수수료를 남긴다(리포트 근거). */
    @Entity(name = "Coupon")
    @Table(name = "coupons")
    @Getter
    @Setter
    public static class Coupon {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long promotionId;
        private Long userId;
        private Instant claimedAt = Instant.now();
        private Instant expiresAt;
        private Instant usedAt;
        private String orderNo;
        private Long shopOrderId;
        private long orderAmount;
        private long discountKrw;
        private long feeKrw;
        private boolean expiringNotified;
    }

    public interface CouponRepo extends JpaRepository<Coupon, Long> {
        Optional<Coupon> findByPromotionIdAndUserId(Long promotionId, Long userId);
        List<Coupon> findByUserIdOrderByClaimedAtDesc(Long userId);
        List<Coupon> findByPromotionIdOrderByClaimedAtAsc(Long promotionId);
        List<Coupon> findByOrderNo(String orderNo);
        @Query("select c from Coupon c where c.usedAt is null and c.expiringNotified = false and c.expiresAt > :now and c.expiresAt <= :until")
        List<Coupon> expiring(Instant now, Instant until);
        @Query("select c from Coupon c where c.usedAt >= :from and c.usedAt < :to and c.promotionId in (select p.id from Promotion p where p.brandId = :brandId)")
        List<Coupon> usedByBrand(Long brandId, Instant from, Instant to);
    }
}
