package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.publicdata.IngredientGuides;
import java.lang.reflect.Method;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 재료 고르는 법: 재료 이름 맞추기(한 글자·요리 이름은 정확히, 긴 이름 먼저)와 자료 파일 */
class IngredientGuidesTest {
    @SuppressWarnings("unchecked")
    private static List<IngredientGuides.Guide> guides() throws Exception {
        Method m = IngredientGuides.class.getDeclaredMethod("load");
        m.setAccessible(true);
        return ((IngredientGuides.GuideFile) m.invoke(null)).guides();
    }

    private static String hit(List<IngredientGuides.Guide> g, String name) throws Exception {
        Method m = IngredientGuides.class.getDeclaredMethod("match", List.class, String.class);
        m.setAccessible(true);
        IngredientGuides.Guide r = (IngredientGuides.Guide) m.invoke(null, g, name);
        return r == null ? null : r.name();
    }

    @Test
    void fileLoadsWithoutHealthClaims() throws Exception {
        var g = guides();
        assertThat(g).hasSizeGreaterThan(100);
        assertThat(g).allSatisfy(x -> {
            assertThat(x.choose().size() + x.prep().size() + x.eat().size()).isPositive();
            for (var s : x.choose()) assertThat(s).doesNotContain("예방", "항암", "치료");
            for (var s : x.prep()) assertThat(s).doesNotContain("예방", "항암", "치료");
        });
    }

    @Test
    void matchesByLongestNameAndKeepsShortNamesExact() throws Exception {
        var g = guides();
        assertThat(hit(g, "다진 마늘")).isEqualTo("마늘");
        assertThat(hit(g, "풋마늘")).isEqualTo("풋마늘");
        assertThat(hit(g, "닭안심")).isEqualTo("닭가슴살/닭안심");
        assertThat(hit(g, "무")).isEqualTo("무");
        assertThat(hit(g, "무화과")).isEqualTo("무화과");
        assertThat(hit(g, "무말랭이")).isNull();          // '무'는 한 글자라 정확히 같을 때만
        assertThat(hit(g, "배즙")).isNull();
        assertThat(hit(g, "고기만두")).isNull();          // 요리 이름(만두)도 정확히 같을 때만
        assertThat(hit(g, "냉동 만두")).isEqualTo("만두"); // 띄어 쓴 마지막 낱말이면
        assertThat(hit(g, "")).isNull();
    }
}
