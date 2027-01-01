package com.sotdam.api.common;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/** 정산 월·일 계산은 모두 한국 시간 기준. */
public final class Months {
    public static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private Months() {}

    public static String ym(Instant at) { return YearMonth.from(at.atZone(KST)).toString(); }
    public static String currentYm() { return ym(Instant.now()); }
    public static LocalDate today() { return LocalDate.now(KST); }
    public static YearMonth parse(String ym) {
        try { return YearMonth.parse(ym); } catch (Exception e) { throw ApiException.invalid("월은 YYYY-MM 형식이에요"); }
    }
    public static Instant startOf(YearMonth m) { return m.atDay(1).atStartOfDay(KST).toInstant(); }
    public static Instant startOfDay(LocalDate d) { return d.atStartOfDay(KST).toInstant(); }
    /** now 에서 ago 만큼 전. 지난달로 넘어가면 이번 달 첫 순간(매달 1일에 만든 시드가 지난달 정산에 섞이지 않게) */
    public static Instant agoThisMonth(Instant now, java.time.Duration ago) {
        Instant at = now.minus(ago), start = startOf(YearMonth.from(now.atZone(KST)));
        return at.isBefore(start) ? start : at;
    }
    public static ZonedDateTime nowKst() { return ZonedDateTime.now(KST); }
}
