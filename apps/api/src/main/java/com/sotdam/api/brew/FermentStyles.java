package com.sotdam.api.brew;

import com.sotdam.api.common.Json;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import tools.jackson.core.type.TypeReference;

/**
 * v4 B3: 솥담 자체 스타일 가이드(직접 쓴 근사 범위값). 원본은 classpath seed/ferment-styles.json 하나 —
 * packages/shared/src/styles.ts 의 FERMENT_STYLES가 같은 내용이고, 공용 테스트(calc-v4.test.ts)가 둘이 같은지 확인한다.
 */
public final class FermentStyles {
    private FermentStyles() {}

    public record Style(String code, String name, String kind, double[] og, double[] fg, double[] abv, String description) {}

    /** 계약 FermentBatch.styleCheck 모양(값이 없으면 키 생략) */
    public record Check(String og, String fg, String abv) {}

    private static volatile Map<String, Style> byCode;

    private static Map<String, Style> load() {
        Map<String, Style> m = byCode;
        if (m != null) return m;
        try (InputStream in = FermentStyles.class.getResourceAsStream("/seed/ferment-styles.json")) {
            if (in == null) throw new IllegalStateException("seed/ferment-styles.json 이 없어요");
            List<Style> list = Json.read(new String(in.readAllBytes(), StandardCharsets.UTF_8), new TypeReference<List<Style>>() {});
            Map<String, Style> out = new LinkedHashMap<>();
            for (Style s : list) out.put(s.code(), s);
            byCode = m = java.util.Collections.unmodifiableMap(out);
            return m;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public static List<Style> all() { return List.copyOf(load().values()); }

    public static Optional<Style> find(String code) { return code == null ? Optional.empty() : Optional.ofNullable(load().get(code)); }

    /** 범위 비교. 범위가 [0,0](김치·장 — 비중 대신 염도)이거나 값이 없으면 그 항목은 null. 셋 다 null이면 null. */
    public static Check check(Style s, Double og, Double fg, Double abv) {
        if (s == null) return null;
        String a = cmp(og, s.og()), b = cmp(fg, s.fg()), c = cmp(abv, s.abv());
        return a == null && b == null && c == null ? null : new Check(a, b, c);
    }

    private static String cmp(Double v, double[] r) {
        if (v == null || r == null || r.length != 2 || (r[0] == 0 && r[1] == 0)) return null;
        // 비중은 소수 셋째 자리, 도수는 소수 첫째 자리까지만 의미가 있어서 아주 작은 오차는 범위 안으로 본다
        double eps = 1e-9;
        return v < r[0] - eps ? "LOW" : v > r[1] + eps ? "HIGH" : "IN";
    }
}
