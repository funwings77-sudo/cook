package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Months;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class MonthsTest {
    private static Instant kst(String t) { return Instant.parse(t + "+09:00"); }

    @Test
    void 며칠_전이_지난달이면_이번_달_첫_순간() {
        Duration day = Duration.ofDays(1);
        assertThat(Months.agoThisMonth(kst("2027-01-01T13:00:00"), day)).isEqualTo(kst("2027-01-01T00:00:00"));
        assertThat(Months.agoThisMonth(kst("2027-01-01T00:30:00"), Duration.ofHours(1))).isEqualTo(kst("2027-01-01T00:00:00"));
        assertThat(Months.agoThisMonth(kst("2027-01-02T13:00:00"), day)).isEqualTo(kst("2027-01-01T13:00:00"));
        assertThat(Months.agoThisMonth(kst("2027-01-31T13:00:00"), day)).isEqualTo(kst("2027-01-30T13:00:00"));
    }
}
