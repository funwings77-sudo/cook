package com.sotdam.api.kitchen;

import com.sotdam.api.common.ApiException;
import org.springframework.http.HttpStatus;

/** docs/FEATURES.md §2 — v3 구독 혜택·한도(요금제 코드 → 숫자). Integer.MAX_VALUE = 무제한. */
public final class PersonalLimits {
    private PersonalLimits() {}

    public static final int UNLIMITED = Integer.MAX_VALUE;

    private static boolean free(String plan) { return plan == null || "FREE".equals(plan); }
    private static boolean master(String plan) { return "MASTER".equals(plan); }

    /** AI 재료 레시피 / 발효 도우미: 하루 3·30·100회씩 */
    public static int aiDaily(String plan) { return free(plan) ? 3 : master(plan) ? 100 : 30; }

    /** 사진으로 레시피 가져오기(AI): 월 3·30·100회 */
    public static int importImageMonthly(String plan) { return free(plan) ? 3 : master(plan) ? 100 : 30; }

    /** 영상으로 레시피 가져오기(AI · 장면 + 음성 분석): 월 2·20·60회 */
    public static int importVideoMonthly(String plan) { return free(plan) ? 2 : master(plan) ? 60 : 20; }

    /** 식단 제안 일수: FREE 1일, 구독 7일 */
    public static int suggestDays(String plan) { return free(plan) ? 1 : 7; }

    /** 레시피 박스 개수: FREE 3개 */
    public static int collections(String plan) { return free(plan) ? 3 : UNLIMITED; }

    /** 전문가 상담 질문: FREE 불가, PLUS·FAMILY 월 5개, MASTER 월 20개 */
    public static int expertMonthly(String plan) { return free(plan) ? 0 : master(plan) ? 20 : 5; }

    /** 구독이 필요한 기능(402 PLAN_REQUIRED) */
    public static ApiException planRequired(String message) {
        return new ApiException(HttpStatus.PAYMENT_REQUIRED, "PLAN_REQUIRED", message);
    }
}
