package com.sotdam.api.ferment;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * 배치 통계 — packages/shared/src/calc.ts 의 abvFromGravity·sugarBreak 와 같은 식.
 *  abv = (OG − 현재 비중) × 131.25 (소수 1자리)
 *  겉보기 발효도 = (OG − 현재) / (OG − 1.000) × 100
 *  당 1/3 분해 지점 = OG − (OG − 기대 최종 비중) / 3 (기대 최종 비중 = targetFg, 없으면 1.000)
 *  흐름(trend): 최근 비중 기록 2~3개의 하루당 감소 폭(비중 포인트, 0.001 = 1포인트)
 *    ≥ 2 → ACTIVE, 0.5~2 → SLOWING, < 0.5 → 목표 근처(또는 발효도 70% 이상)면 STABLE, 아니면 STALLED
 */
public final class BatchStats {
    private BatchStats() {}

    /**
     * trendText·tempWarning은 한국어 문장, 나머지 *Code·숫자는 다른 언어 화면이 직접 문장을 만들 때 쓴다.
     * trendCode: NO_DATA_NONE(비중 기록 없음) · NO_DATA_ONE(1번) · ACTIVE · SLOWING · STABLE · STALLED
     * tempWarningCode: TOO_COLD · TOO_HOT (경고 없으면 null), tempMin·tempMax: 권장 온도 범위
     */
    public record Stats(Double abvEstimate, Double attenuationPct, Boolean sugarBreakReached, String trend, String trendText,
                        Double lastTempC, String tempWarning, String trendCode, Double pointsPerDay, String tempWarningCode,
                        Double tempMin, Double tempMax) {}

    /** 종류별 권장 온도(°C) — 일반적인 가정 발효 범위 */
    static final Map<String, double[]> TEMP_RANGE = Map.ofEntries(
            Map.entry("MAKGEOLLI", new double[]{20, 28}), Map.entry("YAKJU", new double[]{15, 25}),
            Map.entry("WINE", new double[]{18, 27}), Map.entry("MEAD", new double[]{16, 24}),
            Map.entry("CIDER", new double[]{15, 24}), Map.entry("BEER", new double[]{8, 22}),
            Map.entry("KOMBUCHA", new double[]{20, 30}), Map.entry("KIMCHI", new double[]{0, 25}),
            Map.entry("JANG", new double[]{10, 30}), Map.entry("SOURDOUGH_STARTER", new double[]{20, 30}),
            Map.entry("BREAD", new double[]{22, 30}));

    static final Map<String, String> KIND_NAME = Map.ofEntries(
            Map.entry("MAKGEOLLI", "막걸리"), Map.entry("YAKJU", "약주"), Map.entry("WINE", "와인"), Map.entry("MEAD", "미드(벌꿀술)"),
            Map.entry("CIDER", "사이다(사과술)"), Map.entry("BEER", "맥주"), Map.entry("KOMBUCHA", "콤부차"), Map.entry("KIMCHI", "김치"),
            Map.entry("JANG", "장"), Map.entry("SOURDOUGH_STARTER", "사워도우 발효종"), Map.entry("BREAD", "빵 반죽"), Map.entry("OTHER", "발효"));

    public static final List<String> KINDS = List.of("MAKGEOLLI", "YAKJU", "WINE", "MEAD", "CIDER", "BEER", "KOMBUCHA", "KIMCHI", "JANG",
            "SOURDOUGH_STARTER", "BREAD", "OTHER");

    public static double abv(double og, double fg) { return Math.round((og - fg) * 131.25 * 10) / 10.0; }

    public static boolean sugarBreak(double og, double current, double expectedFg) {
        double breakAt = Math.round((og - (og - expectedFg) / 3) * 1000) / 1000.0;
        return current <= breakAt;
    }

    public static Stats compute(String kind, Double ogIn, Double targetFg, List<FermentBatch.Log> logs) {
        List<FermentBatch.Log> grav = logs.stream().filter(l -> l.gravity() != null).toList();
        Double og = ogIn != null ? ogIn : grav.isEmpty() ? null : grav.getFirst().gravity();
        Double current = grav.isEmpty() ? null : grav.getLast().gravity();
        Double abv = null, att = null;
        Boolean sugar = null;
        if (og != null && current != null && (ogIn != null || grav.size() > 1)) {
            abv = og >= current ? abv(og, current) : 0.0;
            if (og > 1.0) att = Math.round(Math.max(0, (og - current) / (og - 1.0) * 100) * 10) / 10.0;
            sugar = sugarBreak(og, current, targetFg != null ? targetFg : 1.0);
        }

        String trend, text, trendCode;
        Double ppd = null;
        if (grav.size() < 2) {
            trend = "NO_DATA";
            trendCode = grav.isEmpty() ? "NO_DATA_NONE" : "NO_DATA_ONE";
            text = grav.isEmpty() ? "비중을 두 번 이상 기록하면 발효 흐름을 알려 드려요" : "한 번 더 비중을 재면 발효가 잘 되는지 알려 드려요";
        } else {
            List<FermentBatch.Log> recent = grav.subList(Math.max(0, grav.size() - 3), grav.size());
            FermentBatch.Log a = recent.getFirst(), b = recent.getLast();
            double hours = Math.max(1, Duration.between(Instant.parse(a.at()), Instant.parse(b.at())).toMinutes() / 60.0);
            double pointsPerDay = (a.gravity() - b.gravity()) * 1000 / (hours / 24.0);
            double nearEnd = (targetFg != null ? targetFg : 1.010) + 0.002;
            ppd = Math.round(pointsPerDay * 10) / 10.0;
            if (pointsPerDay >= 2) { trend = "ACTIVE"; text = "활발하게 발효되고 있어요. 단맛이 하루에 " + fmt(pointsPerDay) + "포인트씩 줄고 있어요"; }
            else if (pointsPerDay >= 0.5) { trend = "SLOWING"; text = "발효가 느려지고 있어요. 곧 끝나 가는 신호일 수 있어요"; }
            else if (b.gravity() <= nearEnd || (att != null && att >= 70)) { trend = "STABLE"; text = "비중이 거의 변하지 않아요. 발효가 끝난 것 같아요. 하루 이틀 더 재서 같으면 걸러도 돼요"; }
            else { trend = "STALLED"; text = "아직 단맛이 남았는데 발효가 멈춘 것 같아요. 따뜻한 곳(권장 온도)으로 옮기고 살살 저어 보세요"; }
            trendCode = trend;
        }

        Double lastTemp = null;
        for (FermentBatch.Log l : logs) if (l.tempC() != null) lastTemp = l.tempC();
        String warning = null, warningCode = null;
        double[] range = TEMP_RANGE.get(kind);
        if (lastTemp != null && range != null && (lastTemp < range[0] || lastTemp > range[1])) {
            String name = KIND_NAME.getOrDefault(kind, "발효");
            warning = "지금 " + fmt(lastTemp) + "°C예요. " + name + "은(는) 보통 " + fmt(range[0]) + "~" + fmt(range[1]) + "°C에서 잘 돼요. "
                    + (lastTemp < range[0] ? "너무 차가우면 발효가 느려지거나 멈춰요" : "너무 따뜻하면 시큼하거나 이상한 냄새가 날 수 있어요");
            warningCode = lastTemp < range[0] ? "TOO_COLD" : "TOO_HOT";
        }
        return new Stats(abv, att, sugar, trend, text, lastTemp, warning, trendCode, ppd, warningCode,
                range == null ? null : range[0], range == null ? null : range[1]);
    }

    static String fmt(double d) {
        double r = Math.round(d * 10) / 10.0;
        return r == Math.floor(r) ? String.valueOf((long) r) : String.valueOf(r);
    }
}
