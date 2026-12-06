package com.sotdam.api.recipe;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 레시피 테마: 나라·지역과 따로, 성격으로 묶어 보기(찾기 화면 칩 · /recipes/themes).
 * - 출처가 정해 주는 테마(STICKY: 정밀 레시피·급식 메뉴·명절 음식·향토요리)는 가져오기가 붙이고, 저장할 때 지우지 않는다.
 * - 나머지는 제목·분류·지역으로 저장할 때마다 다시 정한다(크리에이터 레시피도 같은 규칙).
 */
public final class RecipeThemes {
    private RecipeThemes() {}

    public static final List<String> CODES = List.of("LOCAL", "FESTIVE", "ONE_BOWL", "KIMCHI", "PRESERVE", "PRECISION", "SCHOOL", "HEALTHY");
    static final Set<String> STICKY = Set.of("LOCAL", "FESTIVE", "PRECISION", "SCHOOL");

    public static String encode(List<String> codes) {
        return codes == null || codes.isEmpty() ? "" : "|" + String.join("|", codes) + "|";
    }

    /** 출처 테마(sticky) + 규칙 테마. 순서는 CODES 순 */
    public static List<String> derive(Recipe r, List<String> explicit) {
        Set<String> out = new LinkedHashSet<>();
        if (explicit != null) for (String c : explicit) if (c != null && CODES.contains(c.trim().toUpperCase())) out.add(c.trim().toUpperCase());
        for (String c : r.themeList()) if (STICKY.contains(c)) out.add(c);
        String t = r.getTitle() == null ? "" : r.getTitle().replace(" ", "");
        if (r.getRegion() != null && !r.getRegion().isBlank()) out.add("LOCAL");
        if (has(t, "떡국", "송편", "오곡밥", "약과", "약식", "약밥", "식혜", "수정과", "강정", "화전", "시루떡", "인절미", "동지팥죽", "팥죽", "잡채", "갈비찜", "동그랑땡", "육원전", "녹두전", "빈대떡", "오세치", "ぞうに", "おせち"))
            out.add("FESTIVE");
        if (has(t, "덮밥", "국밥", "비빔밥", "볶음밥", "김밥", "주먹밥", "솥밥", "돌솥밥", "쌈밥", "카레라이스", "오므라이스", "리조또", "파에야", "丼", "どんぶり")
                || "NOODLE".equals(r.getCourse()))
            out.add("ONE_BOWL");
        boolean kimchi = (t.endsWith("김치") || has(t, "깍두기", "동치미", "겉절이", "섞박지", "소박이", "나박김치", "백김치", "보쌈김치"))
                && !has(t, "찌개", "볶음밥", "전", "국", "만두", "볶음", "말이", "피자", "부침");
        if (kimchi) out.add("KIMCHI");
        if (kimchi || "PRESERVE".equals(r.getCourse()) || "FERMENTATION".equals(r.getCategory())
                || has(t, "장아찌", "절임", "피클", "젓갈", "식해", "매실청", "유자청", "레몬청", "생강청", "자몽청", "잼", "漬", "味噌", "된장", "고추장", "간장담그기"))
            out.add("PRESERVE");
        boolean lowTip = r.getTips() != null && r.getTips().stream().anyMatch(x -> x != null && (x.contains("저감") || x.contains("나트륨") || x.contains("저염")));
        if (lowTip || has(t, "저염", "저당", "저칼로리", "다이어트")) out.add("HEALTHY");
        List<String> sorted = new ArrayList<>();
        for (String c : CODES) if (out.contains(c)) sorted.add(c);
        return sorted;
    }

    private static boolean has(String t, String... words) {
        for (String w : words) if (t.contains(w)) return true;
        return false;
    }
}
