package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.SubscriptionRecognition;
import com.sotdam.api.common.Allocation;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.RevenuePolicy;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MoneyRulesTest {
    final RevenuePolicy p = RevenuePolicy.defaults();

    @Test
    void 웹결제_플러스_월간_순매출() {
        var b = MoneyCalculator.consumer(5_900, "WEB_PG", p);
        assertThat(b.vat()).isEqualTo(536);          // 5900 - round(5900/1.1)=5364
        assertThat(b.channelFee()).isEqualTo(195);   // 5900 × 3.3% = 194.7
        assertThat(b.net()).isEqualTo(5_169);
        assertThat(b.vat() + b.channelFee() + b.net()).isEqualTo(5_900);
    }

    @Test
    void 앱스토어_수수료는_공급가_기준() {
        var b = MoneyCalculator.consumer(5_900, "APPLE", p);
        assertThat(b.channelFee()).isEqualTo(805);   // 5364 × 15% = 804.6
        assertThat(b.net()).isEqualTo(4_559);
    }

    @Test
    void 원천징수는_10원_미만_절사() {
        assertThat(MoneyCalculator.withholding(123_456, p.withholdingRate())).isEqualTo(4_070); // 4074.0 → 4070
        assertThat(MoneyCalculator.withholding(-5_000, p.withholdingRate())).isZero();
    }

    @Test
    void 배분_합계는_원단위까지_정확() {
        Map<String, BigDecimal> w = new LinkedHashMap<>();
        w.put("a", BigDecimal.ONE); w.put("b", BigDecimal.ONE); w.put("c", BigDecimal.ONE);
        var r = Allocation.allocate(100, w);
        assertThat(r.values().stream().mapToLong(Long::longValue).sum()).isEqualTo(100);
        assertThat(r).containsEntry("a", 34L).containsEntry("b", 33L).containsEntry("c", 33L);
        assertThat(Allocation.allocate(0, w)).isEmpty();
    }

    @Test
    void 연간구독은_12개월에_나눠_인식() {
        Purchase pu = new Purchase();
        pu.setBillingPeriod("YEARLY"); pu.setYm("2026-01"); pu.setNet(100_003); pu.setGross(129_000); pu.setVat(11_727);
        long sum = 0;
        for (int i = 0; i < 12; i++) sum += SubscriptionRecognition.netFor(pu, java.time.YearMonth.of(2026, 1).plusMonths(i).toString());
        assertThat(sum).isEqualTo(100_003);
        assertThat(SubscriptionRecognition.netFor(pu, "2026-01")).isEqualTo(8_334);
        assertThat(SubscriptionRecognition.netFor(pu, "2027-01")).isZero();
        assertThat(SubscriptionRecognition.recognizedSupplyUntil(pu, "2026-03", false)).isEqualTo(2 * 9_773 + 0); // (129000-11727)=117273 → 9773 + ...
    }

    @Test
    void 정책_검증() {
        assertThat(org.assertj.core.api.Assertions.catchThrowable(() -> new RevenuePolicy(
                p.vatRate(), p.channelFeeRate(), Map.of("PLUS", new BigDecimal("0.5"), "FAMILY", new BigDecimal("0.5"), "MASTER", new BigDecimal("0.8")),
                new BigDecimal("0.35"), p.points(), p.verifiedMultiplier(), p.adCreatorShare(), p.paidRecipeCreatorShare(), p.classCreatorShare(),
                p.tipCreatorShare(), p.commissionRate(), p.attributionShareOfCommission(), p.attributionWindowDays(), p.bookingCommissionRate(),
                p.tieupCreatorShare(), p.dataLicenseCreatorShare(), p.partnerProCommissionDiscount(), p.withholdingRate(), p.minPayout(),
                p.payoutDayOfMonth(), p.adFrequencyCapPerDay(), p.adMaxPerCards(), p.cpmKrw(), p.cpcKrw(), p.cpcookKrw()).validate()))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
