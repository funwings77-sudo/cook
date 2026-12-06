package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeThemes;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 레시피 테마: 출처가 붙인 테마는 남고, 나머지는 제목·분류·지역 규칙으로 */
class RecipeThemesTest {
    private static Recipe r(String title, String course, String category, String region) {
        Recipe r = new Recipe();
        r.setTitle(title);
        r.setCourse(course);
        r.setCategory(category);
        r.setRegion(region);
        return r;
    }

    @Test
    void 제목과_분류로_테마를_정한다() {
        assertThat(RecipeThemes.derive(r("배추김치", "SIDE", "FERMENTATION", null), null)).containsExactly("KIMCHI", "PRESERVE");
        assertThat(RecipeThemes.derive(r("김치찌개", "SOUP", "COOKING", null), null)).doesNotContain("KIMCHI");
        assertThat(RecipeThemes.derive(r("불고기덮밥", "RICE", "COOKING", null), null)).containsExactly("ONE_BOWL");
        assertThat(RecipeThemes.derive(r("떡국", "SOUP", "COOKING", null), null)).containsExactly("FESTIVE");
        assertThat(RecipeThemes.derive(r("닭갈비", "MAIN", "COOKING", "강원도"), null)).containsExactly("LOCAL");
        assertThat(RecipeThemes.derive(r("청경채 볶음", "SIDE", "COOKING", null), null)).isEmpty();
    }

    @Test
    void 출처_테마는_남고_모르는_코드는_버린다() {
        Recipe x = r("흰밥", "RICE", "COOKING", null);
        assertThat(RecipeThemes.derive(x, List.of("PRECISION", "WHATEVER"))).containsExactly("PRECISION");
        x.setThemes(RecipeThemes.encode(List.of("PRECISION", "SCHOOL")));
        assertThat(RecipeThemes.derive(x, null)).containsExactly("PRECISION", "SCHOOL");
    }
}
