package com.sotdam.api.billing;

import java.util.List;

/**
 * 소비자 요금제(VAT 포함 원). 구독 단독 의존(Cookpad 사례)을 피하려고 묶음(MASTER)·가족·연간 할인을 함께 둔다.
 * 앱스토어 상품 ID 규칙: sotdam_{plan}_{monthly|yearly}  (예: sotdam_plus_yearly)
 */
public final class PlanCatalog {
    private PlanCatalog() {}

    public record Limits(int aiPantryPerMonth, int activeBatches, boolean ads, boolean offline, boolean classesIncluded) {}

    public record Plan(String code, String name, long monthlyKrw, long yearlyKrw, int trialDays, int seats,
                       List<String> features, Limits limits) {}

    public static final Plan FREE = new Plan("FREE", "무료", 0, 0, 0, 1,
            List.of("모든 무료 레시피와 요리 모드", "발효 기록 3개", "AI 재료 추천 월 3회", "광고는 목록에만(요리 중에는 없음)"),
            new Limits(3, 3, true, false, false));
    public static final Plan PLUS = new Plan("PLUS", "플러스", 5_900, 49_000, 7, 1,
            List.of("광고 없음", "구독 레시피 전체", "AI 재료 추천 무제한", "발효 기록 무제한", "오프라인 저장", "식단·장보기 자동 정리"),
            new Limits(Integer.MAX_VALUE, Integer.MAX_VALUE, false, true, false));
    public static final Plan FAMILY = new Plan("FAMILY", "패밀리", 8_900, 79_000, 7, 4,
            List.of("플러스의 모든 것", "가족 4명까지", "공유 장볼 목록", "보호자 설정"),
            new Limits(Integer.MAX_VALUE, Integer.MAX_VALUE, false, true, false));
    public static final Plan MASTER = new Plan("MASTER", "마스터 패스", 14_900, 129_000, 7, 1,
            List.of("플러스의 모든 것", "마스터 패스 포함 클래스 전체 시청", "셰프 라이브 다시보기", "클래스·체험 10% 할인"),
            new Limits(Integer.MAX_VALUE, Integer.MAX_VALUE, false, true, true));

    public static final List<Plan> ALL = List.of(FREE, PLUS, FAMILY, MASTER);

    public static Plan of(String code) {
        return ALL.stream().filter(p -> p.code().equals(code)).findFirst().orElseThrow(() -> new IllegalArgumentException("없는 요금제예요: " + code));
    }

    public static long price(String plan, String period) {
        Plan p = of(plan);
        return "YEARLY".equals(period) ? p.yearlyKrw() : p.monthlyKrw();
    }

    /**
     * 앱스토어 단품 가격 단계(원, VAT 포함). 스토어는 정해진 가격 단계만 팔 수 있으므로
     * 레시피·클래스 상품은 sotdam_recipe_{가격}·sotdam_class_{가격}처럼 가격마다 하나씩 등록하고, 앱이 대상 id를 서버에 알린다.
     */
    public static final List<Long> PRICE_TIERS = List.of(1_900L, 2_900L, 3_900L, 4_900L, 5_900L, 7_900L, 9_900L, 12_000L, 15_000L,
            19_000L, 25_000L, 29_000L, 39_000L, 49_000L, 59_000L, 69_000L, 89_000L, 99_000L);
    public static final List<Long> TIP_TIERS = List.of(1_000L, 3_000L, 5_000L, 10_000L, 30_000L);

    public static boolean isTier(Long price) { return price != null && PRICE_TIERS.contains(price); }

    public record SubProduct(String plan, String period, String productId) {}
    public record StoreProducts(List<SubProduct> subscriptions, List<Long> priceTiers, List<Long> tipTiers) {}

    public static StoreProducts storeProducts() {
        List<SubProduct> subs = new java.util.ArrayList<>();
        for (Plan p : List.of(PLUS, FAMILY, MASTER))
            for (String period : List.of("MONTHLY", "YEARLY"))
                subs.add(new SubProduct(p.code(), period, "sotdam_" + p.code().toLowerCase() + "_" + period.toLowerCase()));
        return new StoreProducts(subs, PRICE_TIERS, TIP_TIERS);
    }

    /** 단품 상품 ID(sotdam_{recipe|class|tip}_{원}) → [KIND, 가격]. 형식이 다르면 null */
    public static Object[] parseOneTime(String productId) {
        if (productId == null) return null;
        var m = java.util.regex.Pattern.compile("^sotdam_(recipe|class|tip)_([0-9]{3,6})$").matcher(productId.toLowerCase());
        if (!m.matches()) return null;
        return new Object[]{m.group(1).toUpperCase(), Long.parseLong(m.group(2))};
    }

    /** 스토어 상품 ID → [plan, period] */
    public static String[] fromProductId(String productId) {
        String[] parts = productId.toLowerCase().split("_");
        if (parts.length < 3 || !parts[0].equals("sotdam")) throw new IllegalArgumentException("알 수 없는 상품 ID: " + productId);
        return new String[]{parts[1].toUpperCase(), parts[2].equals("yearly") ? "YEARLY" : "MONTHLY"};
    }
}
