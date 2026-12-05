package com.sotdam.api.b2b;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.Role;
import com.sotdam.api.user.UserRepository;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 사업자(B2B) 상품 공통: 가격(부가세 포함, 원 단위 정수) · 이용권(채용 HIRING · 데이터 API API) · 사업자 확인.
 * docs/FEATURES.md 3장 기준.
 */
public final class B2b {
    private B2b() {}

    public static final long JOB_POST_KRW = 29_000;        // 공고 1건 30일
    public static final int JOB_POST_DAYS = 30;
    public static final long HIRING_PLAN_KRW = 99_000;     // 채용 이용권 1개월
    public static final long SEAT_MONTHLY_KRW = 19_900;    // 팀 이용권 좌석당 월
    public static final long API_PRO_KRW = 99_000;         // 데이터 API PRO 1개월
    public static final long API_FREE_MONTHLY_CALLS = 1_000;
    public static final long API_PRO_MONTHLY_CALLS = 100_000;
    /** 팀 이용권 공급가 중 TEAM_POOL(클래스 크리에이터) 몫 */
    public static final BigDecimal TEAM_POOL_SHARE = new BigDecimal("0.50");
    /** 데이터 API PRO 공급가 중 DATA_API(동의 크리에이터) 몫 */
    public static final BigDecimal DATA_API_SHARE = new BigDecimal("0.50");

    public static BigDecimal seatDiscount(int months) {
        return switch (months) {
            case 1 -> BigDecimal.ZERO;
            case 3 -> new BigDecimal("0.05");
            case 6 -> new BigDecimal("0.10");
            case 12 -> new BigDecimal("0.15");
            default -> throw ApiException.invalid("기간은 1·3·6·12개월 중에서 골라 주세요");
        };
    }

    /** 좌석 × 월 × ₩19,900 × (1 − 할인), 원 단위 반올림 */
    public static long teamSeatsGross(int seats, int months) {
        if (seats < 1 || seats > 200) throw ApiException.invalid("좌석은 1~200석이에요");
        BigDecimal list = BigDecimal.valueOf(SEAT_MONTHLY_KRW * seats * months);
        return list.multiply(BigDecimal.ONE.subtract(seatDiscount(months))).setScale(0, java.math.RoundingMode.HALF_UP).longValueExact();
    }

    @Entity(name = "B2bEntitlement")
    @Table(name = "b2b_entitlements")
    @Getter
    @Setter
    public static class Entitlement {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long userId;
        private String kind; // HIRING | API
        private Instant activeUntil;
    }

    public interface Entitlements extends JpaRepository<Entitlement, Long> {
        Optional<Entitlement> findByUserIdAndKind(Long userId, String kind);
    }

    /** 사업자 확인 · 이용권 조회/연장 */
    @Component
    public static class Guard {
        private final UserRepository users;
        private final CreatorProfileRepository profiles;
        private final Entitlements entitlements;

        public Guard(UserRepository users, CreatorProfileRepository profiles, Entitlements entitlements) {
            this.users = users;
            this.profiles = profiles;
            this.entitlements = entitlements;
        }

        @Transactional(readOnly = true)
        public void requireBusiness(long uid) {
            boolean role = users.findById(uid).map(u -> u.has(Role.BUSINESS)).orElse(false);
            boolean kind = profiles.findById(uid).map(CreatorProfile::isBusiness).orElse(false);
            if (!role && !kind) throw ApiException.forbidden("사업자 스튜디오에서만 쓸 수 있어요");
        }

        @Transactional(readOnly = true)
        public Optional<Instant> activeUntil(long uid, String kind) {
            Instant now = Instant.now();
            return entitlements.findByUserIdAndKind(uid, kind).map(Entitlement::getActiveUntil).filter(t -> t.isAfter(now));
        }

        /** 남은 기간 뒤에 1개월을 이어 붙인다. 새 만료 시각을 돌려준다. */
        @Transactional
        public Instant extendMonth(long uid, String kind) {
            Entitlement e = entitlements.findByUserIdAndKind(uid, kind).orElseGet(() -> { Entitlement n = new Entitlement(); n.setUserId(uid); n.setKind(kind); return n; });
            Instant now = Instant.now();
            Instant base = e.getActiveUntil() != null && e.getActiveUntil().isAfter(now) ? e.getActiveUntil() : now;
            e.setActiveUntil(base.atZone(com.sotdam.api.common.Months.KST).plusMonths(1).toInstant());
            entitlements.save(e);
            return e.getActiveUntil();
        }

        /** 결제 취소: 1개월을 되돌린다(지금보다 앞이면 지금으로 — 즉시 종료) */
        @Transactional
        public Instant revokeMonth(long uid, String kind) {
            Entitlement e = entitlements.findByUserIdAndKind(uid, kind).orElse(null);
            if (e == null) return Instant.now();
            Instant now = Instant.now();
            Instant back = e.getActiveUntil().atZone(com.sotdam.api.common.Months.KST).minusMonths(1).toInstant();
            e.setActiveUntil(back.isAfter(now) ? back : now);
            return e.getActiveUntil();
        }
    }
}
