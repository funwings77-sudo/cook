package com.sotdam.api.ai;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.kitchen.PersonalLimits;
import jakarta.persistence.*;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AI 사용량 카운터(DB에 저장 — 서버를 다시 켜도 유지). 하루 단위(KST 날짜) 또는 한 달 단위(YYYY-MM).
 *  PANTRY_RECIPE·FERMENT_HELP: 하루 3·30·100회 / IMPORT_IMAGE: 월 3·30·100회 / IMPORT_VIDEO(영상으로 레시피): 월 2·20·60회
 */
@Service
public class AiUsageService {
    public static final String PANTRY = "PANTRY_RECIPE";
    public static final String FERMENT = "FERMENT_HELP";
    public static final String IMPORT_IMAGE = "IMPORT_IMAGE";
    public static final String IMPORT_VIDEO = "IMPORT_VIDEO";

    private static boolean monthly(String key) { return IMPORT_IMAGE.equals(key) || IMPORT_VIDEO.equals(key); }

    @Entity(name = "AiUsageCounter")
    @Table(name = "ai_usage")
    @Getter
    @Setter
    public static class Counter {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long userId;
        private String usageKey;
        private String periodKey;
        private int used;
    }

    public interface Counters extends JpaRepository<Counter, Long> {
        Optional<Counter> findByUserIdAndUsageKeyAndPeriodKey(Long userId, String usageKey, String periodKey);
    }

    public record Use(int used, int limit) {}

    private final Counters counters;
    private final EntitlementService entitlements;

    public AiUsageService(Counters counters, EntitlementService entitlements) {
        this.counters = counters;
        this.entitlements = entitlements;
    }

    static String period(String key) { return monthly(key) ? Months.currentYm() : Months.today().toString(); }

    public int limit(long uid, String key) {
        String plan = entitlements.planOf(uid);
        if (IMPORT_VIDEO.equals(key)) return PersonalLimits.importVideoMonthly(plan);
        return IMPORT_IMAGE.equals(key) ? PersonalLimits.importImageMonthly(plan) : PersonalLimits.aiDaily(plan);
    }

    @Transactional(readOnly = true)
    public Use usage(long uid, String key) {
        int used = counters.findByUserIdAndUsageKeyAndPeriodKey(uid, key, period(key)).map(Counter::getUsed).orElse(0);
        return new Use(used, limit(uid, key));
    }

    /** 한도가 남았는지 확인(넘으면 429 LIMIT_REACHED) */
    public void check(long uid, String key) {
        Use u = usage(uid, key);
        if (u.used() >= u.limit()) {
            String when = monthly(key) ? "이번 달" : "오늘";
            throw ApiException.limit(when + " 쓸 수 있는 " + u.limit() + "회를 다 썼어요" + ("FREE".equals(entitlements.planOf(uid)) ? ". 구독하면 더 많이 쓸 수 있어요" : ""));
        }
    }

    /** 1회 사용 기록 → 남은 횟수 */
    @Transactional
    public int consume(long uid, String key) {
        check(uid, key);
        String p = period(key);
        Counter c = counters.findByUserIdAndUsageKeyAndPeriodKey(uid, key, p).orElseGet(() -> {
            Counter n = new Counter();
            n.setUserId(uid); n.setUsageKey(key); n.setPeriodKey(p);
            return n;
        });
        c.setUsed(c.getUsed() + 1);
        counters.save(c);
        return Math.max(0, limit(uid, key) - c.getUsed());
    }
}
