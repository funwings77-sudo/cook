package com.sotdam.api.market;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.kitchen.RecipeImporter;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;

/** v4(S1) 커머스·마케팅 공용 규칙: 배분율·가격 단계·오류·날짜·외부 주소 검사 */
public final class V4 {
    private V4() {}

    /** 라이브 1회 가격 단계(원, 부가세 포함) */
    public static final List<Long> LIVE_PRICE_TIERS = List.of(0L, 5_900L, 9_900L, 19_900L, 29_900L);
    /** 라이브 판매: 크리에이터 80%(순매출 기준, 단품 클래스와 같은 방식) · 플랫폼 20%(REVENUE:LIVE_FEE) */
    public static final BigDecimal LIVE_CREATOR_SHARE = new BigDecimal("0.80");
    /** 협찬: 크리에이터 85%(협찬비 공급가 기준) · 플랫폼 15%(REVENUE:SPONSORSHIP_FEE) */
    public static final BigDecimal SPONSOR_CREATOR_SHARE = new BigDecimal("0.85");
    /** 판촉 쿠폰 성과 수수료: 쿠폰이 쓰인 주문 금액(할인 후)의 5% — 판매자 정산에서 차감(REVENUE:PROMO_FEE) */
    public static final BigDecimal PROMO_FEE_RATE = new BigDecimal("0.05");
    /** 브랜드 등급(연간 집행액) */
    public static final long ROYAL_KRW = 10_000_000, GOLD_KRW = 3_000_000;

    public static ApiException soldOut(String msg) { return new ApiException(HttpStatus.CONFLICT, "SOLD_OUT", msg); }
    public static ApiException notReady(String msg) { return new ApiException(HttpStatus.CONFLICT, "NOT_READY", msg); }
    public static ApiException paymentRequired(String msg) { return new ApiException(HttpStatus.PAYMENT_REQUIRED, "PAYMENT_REQUIRED", msg); }

    /** "2026-12-24" 또는 ISO 시각. endOfDay=true면 날짜만 준 경우 그날 23:59:59(KST) */
    public static Instant instant(String s, boolean endOfDay, String field) {
        if (s == null || s.isBlank()) throw ApiException.invalid(field + "이(가) 필요해요");
        String v = s.trim();
        try {
            if (v.length() == 10) {
                LocalDate d = LocalDate.parse(v);
                return endOfDay ? d.plusDays(1).atStartOfDay(Months.KST).toInstant().minusSeconds(1) : d.atStartOfDay(Months.KST).toInstant();
            }
            return java.time.OffsetDateTime.parse(v).toInstant();
        } catch (DateTimeParseException e) {
            try { return Instant.parse(v); } catch (DateTimeParseException e2) { throw ApiException.invalid(field + " 날짜 형식이 올바르지 않아요"); }
        }
    }

    public static LocalDate date(String s, String field) {
        if (s == null || s.isBlank()) throw ApiException.invalid(field + "이(가) 필요해요");
        try { return LocalDate.parse(s.trim().length() > 10 ? s.trim().substring(0, 10) : s.trim()); }
        catch (DateTimeParseException e) { throw ApiException.invalid(field + " 날짜는 YYYY-MM-DD 형식이에요"); }
    }

    /** 날짜의 마지막 순간(KST) */
    public static Instant endOf(LocalDate d) { return d.plusDays(1).atStartOfDay(Months.KST).toInstant().minusSeconds(1); }

    public static String text(String s, String field, int max) {
        if (s == null || s.isBlank()) throw ApiException.invalid(field + "을(를) 적어 주세요");
        String t = s.trim();
        if (t.length() > max) throw ApiException.invalid(field + "은(는) " + max + "자까지예요");
        return t;
    }

    public static String optText(String s, String field, int max) {
        if (s == null || s.isBlank()) return null;
        String t = s.trim();
        if (t.length() > max) throw ApiException.invalid(field + "은(는) " + max + "자까지예요");
        return t;
    }

    /**
     * 외부 방송·다시 보기 주소: https만, 계정 정보·비표준 포트·내부망 이름·사설 IP는 422.
     * 서버가 이 주소를 가져오지는 않으므로 이름 해석이 안 되면 그대로 허용하고, 해석되면 내부 주소인지 확인한다.
     */
    public static String externalHttps(String url, String field) {
        if (url == null || url.isBlank() || url.length() > 500) throw ApiException.invalid(field + " 주소를 넣어 주세요");
        URI u;
        try { u = URI.create(url.trim()); } catch (Exception e) { throw ApiException.invalid(field + " 주소 형식이 올바르지 않아요"); }
        if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getUserInfo() != null) throw blocked(field);
        if (u.getPort() != -1 && u.getPort() != 443) throw blocked(field);
        String host = u.getHost().toLowerCase(Locale.ROOT);
        if (host.equals("localhost") || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.contains("."))
            throw blocked(field);
        try {
            String h = host.startsWith("[") ? host.substring(1, host.length() - 1) : host;
            for (InetAddress a : InetAddress.getAllByName(h)) if (RecipeImporter.isInternal(a)) throw blocked(field);
        } catch (java.net.UnknownHostException ignored) {
            // 해석되지 않는 공개 이름 — 서버가 접속하지 않으므로 허용
        }
        return u.toString();
    }

    private static ApiException blocked(String field) {
        return ApiException.invalid(field + " 주소는 https로 시작하는 공개 주소만 쓸 수 있어요(내부망·사설 IP 불가)");
    }
}
