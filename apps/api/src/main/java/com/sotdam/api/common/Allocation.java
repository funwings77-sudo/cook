package com.sotdam.api.common;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 최대 잔여법(largest remainder) 배분: 정수 금액을 가중치 비율로 나누되 합계가 원 단위까지 정확히 일치한다.
 * 동률은 키의 입력 순서로 결정해 매번 같은 결과를 낸다(재현 가능한 정산).
 */
public final class Allocation {
    private Allocation() {}

    public static <K> Map<K, Long> allocate(long total, Map<K, BigDecimal> weights) {
        Map<K, Long> out = new LinkedHashMap<>();
        BigDecimal sum = weights.values().stream().filter(w -> w.signum() > 0).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (total <= 0 || sum.signum() == 0) return out;
        record Part<K>(K key, long floor, BigDecimal rem, int order) {}
        List<Part<K>> parts = new ArrayList<>();
        long allocated = 0;
        int i = 0;
        for (var e : weights.entrySet()) {
            if (e.getValue().signum() <= 0) continue;
            BigDecimal exact = BigDecimal.valueOf(total).multiply(e.getValue()).divide(sum, 12, RoundingMode.DOWN);
            long floor = exact.setScale(0, RoundingMode.DOWN).longValueExact();
            parts.add(new Part<>(e.getKey(), floor, exact.subtract(BigDecimal.valueOf(floor)), i++));
            allocated += floor;
        }
        long left = total - allocated;
        parts.sort(Comparator.comparing((Part<K> p) -> p.rem).reversed().thenComparingInt(p -> p.order));
        for (int j = 0; j < parts.size(); j++) {
            Part<K> p = parts.get(j);
            out.merge(p.key, p.floor + (j < left ? 1 : 0), Long::sum);
        }
        return out;
    }
}
