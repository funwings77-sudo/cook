package com.sotdam.api.revenue;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 수익 정책 — 슈퍼 마스터가 콘솔에서 바꾸는 모든 숫자. 정산 시점의 정책 스냅샷이 정산서에 남는다.
 * 비율은 소수(0.5 = 50%). 금액은 원.
 */
public record RevenuePolicy(
        BigDecimal vatRate,
        Map<String, BigDecimal> channelFeeRate,      // APPLE·GOOGLE: 공급가 기준, WEB_PG: 결제액 기준
        Map<String, BigDecimal> subPoolRate,         // PLUS·FAMILY·MASTER 구독 순매출 중 레시피 크리에이터 풀
        BigDecimal classPoolRateMaster,              // MASTER 구독 순매출 중 클래스 풀
        Map<String, Integer> points,                 // 사용자 중심 배분 점수
        BigDecimal verifiedMultiplier,
        BigDecimal adCreatorShare,
        BigDecimal paidRecipeCreatorShare,
        BigDecimal classCreatorShare,
        BigDecimal tipCreatorShare,
        Map<String, BigDecimal> commissionRate,      // 상품 카테고리별 중개 수수료(결제액 기준)
        BigDecimal attributionShareOfCommission,     // 레시피→구매 기여 크리에이터 몫(수수료 공급가 기준)
        int attributionWindowDays,
        BigDecimal bookingCommissionRate,
        BigDecimal tieupCreatorShare,
        BigDecimal dataLicenseCreatorShare,
        BigDecimal partnerProCommissionDiscount,
        BigDecimal withholdingRate,
        long minPayout,
        int payoutDayOfMonth,
        int adFrequencyCapPerDay,
        int adMaxPerCards,
        long cpmKrw,
        long cpcKrw,
        long cpcookKrw) {

    public static RevenuePolicy defaults() {
        return new RevenuePolicy(
                bd("0.10"),
                map("APPLE", "0.15", "GOOGLE", "0.15", "WEB_PG", "0.033"),
                map("PLUS", "0.50", "FAMILY", "0.50", "MASTER", "0.35"),
                bd("0.35"),
                new LinkedHashMap<>(Map.of("QUALIFIED_VIEW", 1, "SAVE", 3, "COOK_COMPLETE", 10, "RATE", 2)),
                bd("1.2"),
                bd("0.50"), bd("0.70"), bd("0.70"), bd("0.90"),
                map("FOOD", "0.12", "MEALKIT", "0.12", "KITCHENWARE", "0.10", "APPLIANCE", "0.06", "TRADITIONAL_LIQUOR", "0.10"),
                bd("0.30"), 7,
                bd("0.10"),
                bd("0.70"),
                bd("0.50"),
                bd("0.02"),
                bd("0.033"),
                10_000L, 15,
                3, 6,
                8_000L, 350L, 1_200L);
    }

    public BigDecimal channelFee(String channel) { return require(channelFeeRate, channel, "channelFeeRate"); }
    public BigDecimal subPool(String plan) { return require(subPoolRate, plan, "subPoolRate"); }
    public BigDecimal commission(String category) { return require(commissionRate, category, "commissionRate"); }
    public int pointsFor(String type) { return points.getOrDefault(type, 0); }

    /** 저장 전 검증: 비율은 0~1, 금액은 0 이상, 풀 합계가 100%를 넘지 않게. */
    public void validate() {
        for (BigDecimal r : new BigDecimal[]{vatRate, classPoolRateMaster, verifiedMultiplier.subtract(BigDecimal.ONE), adCreatorShare,
                paidRecipeCreatorShare, classCreatorShare, tipCreatorShare, attributionShareOfCommission, bookingCommissionRate,
                tieupCreatorShare, dataLicenseCreatorShare, partnerProCommissionDiscount, withholdingRate}) {
            if (r == null || r.signum() < 0 || r.compareTo(BigDecimal.ONE) > 0) throw new IllegalArgumentException("비율은 0~100% 사이여야 해요");
        }
        channelFeeRate.values().forEach(RevenuePolicy::checkRate);
        subPoolRate.values().forEach(RevenuePolicy::checkRate);
        commissionRate.values().forEach(RevenuePolicy::checkRate);
        if (subPool("MASTER").add(classPoolRateMaster).compareTo(BigDecimal.ONE) > 0)
            throw new IllegalArgumentException("마스터 패스의 레시피 풀 + 클래스 풀이 100%를 넘을 수 없어요");
        for (String c : commissionRate.keySet())
            if (commission(c).compareTo(partnerProCommissionDiscount) < 0) throw new IllegalArgumentException("파트너 프로 할인이 수수료보다 클 수 없어요");
        if (minPayout < 0 || cpmKrw < 0 || cpcKrw < 0 || cpcookKrw < 0 || adMaxPerCards < 1 || adFrequencyCapPerDay < 0
                || payoutDayOfMonth < 1 || payoutDayOfMonth > 28 || attributionWindowDays < 0)
            throw new IllegalArgumentException("금액·횟수·날짜 값을 확인해 주세요");
    }

    private static void checkRate(BigDecimal r) {
        if (r == null || r.signum() < 0 || r.compareTo(BigDecimal.ONE) > 0) throw new IllegalArgumentException("비율은 0~100% 사이여야 해요");
    }
    private static BigDecimal require(Map<String, BigDecimal> m, String k, String name) {
        BigDecimal v = m.get(k);
        if (v == null) throw new IllegalStateException(name + "에 " + k + " 값이 없어요");
        return v;
    }
    private static BigDecimal bd(String s) { return new BigDecimal(s); }
    private static Map<String, BigDecimal> map(String... kv) {
        Map<String, BigDecimal> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(kv[i], bd(kv[i + 1]));
        return m;
    }
}
