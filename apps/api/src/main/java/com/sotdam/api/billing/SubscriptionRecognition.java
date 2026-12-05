package com.sotdam.api.billing;

import java.time.YearMonth;

/**
 * 구독 매출 인식: 월간은 결제 월에 전액, 연간은 결제 월부터 12개월 동안 1/12씩.
 * 나머지 원 단위는 앞쪽 달부터 1원씩 더해 12개월 합이 원금과 정확히 같다.
 */
public final class SubscriptionRecognition {
    private SubscriptionRecognition() {}

    public static int months(Purchase p) { return "YEARLY".equals(p.getBillingPeriod()) ? 12 : 1; }

    /** 결제 월 기준 몇 번째 달인가(0부터). 인식 기간 밖이면 -1. */
    public static int index(Purchase p, String ym) {
        int i = (int) (YearMonth.parse(p.getYm()).until(YearMonth.parse(ym), java.time.temporal.ChronoUnit.MONTHS));
        return i >= 0 && i < months(p) ? i : -1;
    }

    public static long portion(long total, int months, int index) {
        if (index < 0) return 0;
        long base = total / months, rem = total % months;
        return base + (index < rem ? 1 : 0);
    }

    public static long netFor(Purchase p, String ym) { return portion(p.getNet(), months(p), index(p, ym)); }
    public static long supplyFor(Purchase p, String ym) { return portion(p.getGross() - p.getVat(), months(p), index(p, ym)); }

    /** ym까지(포함 여부 선택) 인식한 공급가 합계 */
    public static long recognizedSupplyUntil(Purchase p, String ym, boolean inclusive) {
        YearMonth end = YearMonth.parse(ym);
        long sum = 0;
        for (int i = 0; i < months(p); i++) {
            YearMonth m = YearMonth.parse(p.getYm()).plusMonths(i);
            if (m.isAfter(end) || (!inclusive && m.equals(end))) break;
            sum += portion(p.getGross() - p.getVat(), months(p), i);
        }
        return sum;
    }
}
