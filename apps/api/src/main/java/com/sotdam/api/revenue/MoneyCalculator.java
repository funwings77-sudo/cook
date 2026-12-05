package com.sotdam.api.revenue;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * 순매출 계산 — 소비자가(VAT 포함) → 부가세 → 결제 채널 수수료 → 순매출.
 *  - 부가세: gross - round(gross / (1+VAT))
 *  - 앱스토어(APPLE·GOOGLE): 공급가(VAT 제외)에 수수료율
 *  - 웹 PG: 실제 결제액(VAT 포함)에 수수료율
 * 반올림은 원 단위 HALF_UP. 모든 결과 합은 gross와 정확히 일치한다(gross = vat + fee + net).
 */
public final class MoneyCalculator {
    private MoneyCalculator() {}

    public record Breakdown(long gross, long vat, long channelFee, long net) {}

    public static Breakdown consumer(long gross, String channel, RevenuePolicy p) {
        long supply = supplyOf(gross, p.vatRate());
        long vat = gross - supply;
        BigDecimal rate = p.channelFee(channel);
        long fee = "WEB_PG".equals(channel) ? pct(gross, rate) : pct(supply, rate);
        return new Breakdown(gross, vat, fee, supply - fee);
    }

    /** B2B(광고·데이터·파트너 프로): 공급가 기준 가격 + VAT 별도. */
    public static Breakdown business(long supply, RevenuePolicy p) {
        long vat = pct(supply, p.vatRate());
        return new Breakdown(supply + vat, vat, 0, supply);
    }

    public static long supplyOf(long grossInclVat, BigDecimal vatRate) {
        return BigDecimal.valueOf(grossInclVat).divide(BigDecimal.ONE.add(vatRate), 0, RoundingMode.HALF_UP).longValueExact();
    }

    public static long pct(long amount, BigDecimal rate) {
        return BigDecimal.valueOf(amount).multiply(rate).setScale(0, RoundingMode.HALF_UP).longValueExact();
    }

    /** 원천징수: 소득세 3% + 지방소득세 0.3%, 10원 미만 절사. */
    public static long withholding(long amount, BigDecimal rate) {
        if (amount <= 0) return 0;
        long raw = BigDecimal.valueOf(amount).multiply(rate).setScale(0, RoundingMode.DOWN).longValueExact();
        return raw / 10 * 10;
    }
}
