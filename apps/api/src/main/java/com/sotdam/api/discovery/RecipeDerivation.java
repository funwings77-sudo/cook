package com.sotdam.api.discovery;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.discovery.DiscoveryDtos.AnalyzeLine;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import jakarta.annotation.PostConstruct;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 레시피 파생 필드: 재료 줄 → 재료 사전 slug, 알레르기, 식단, 1인분 재료비, 식단 역할(course), 자동 영양(추정).
 * Recipe 저장 직전(@PrePersist/@PreUpdate) 훅으로 걸려 있어서 스튜디오·가져오기·시드 어디서 저장하든 같은 규칙이 적용된다.
 * 크리에이터가 영양을 직접 적었으면 그대로 두고, 비어 있거나 이전에 자동 계산한 값이면 다시 계산한다.
 */
@Component
public class RecipeDerivation {
    private static final Logger log = LoggerFactory.getLogger(RecipeDerivation.class);
    public static final List<String> COURSES = List.of("RICE", "NOODLE", "MAIN", "SIDE", "SOUP", "SALAD", "BREAD", "DESSERT", "DRINK", "SAUCE", "PRESERVE");

    private final IngredientService ingredients;
    private final RecipeRepository recipes;

    public RecipeDerivation(IngredientService ingredients, RecipeRepository recipes) {
        this.ingredients = ingredients;
        this.recipes = recipes;
    }

    @PostConstruct
    void install() { Recipe.deriver = this::deriveQuietly; }

    private void deriveQuietly(Recipe r) {
        if (!ingredients.ready()) return; // 시작 직후(사전 색인 전)에는 건너뛰고, 시드가 끝나면 한꺼번에 다시 계산
        try {
            derive(r);
        } catch (RuntimeException e) {
            log.warn("레시피 파생 필드 계산 실패(recipe={}): {}", r.getId(), e.getMessage());
        }
    }

    public static String checkCourse(String c) {
        if (c == null || c.isBlank()) return null;
        String v = c.trim().toUpperCase(Locale.ROOT);
        if (!COURSES.contains(v)) throw ApiException.invalid("알 수 없는 식단 역할이에요: " + c);
        return v;
    }

    /** 레시피 엔티티의 파생 필드를 채운다(저장은 호출한 쪽 트랜잭션이 한다). */
    public void derive(Recipe r) {
        if (r.isUntranslated()) { // 한국어 사전으로는 외국어 재료를 알 수 없다 — 짐작하지 않고 비워 둔다(알레르기 거르기에서는 따로 뺀다)
            r.setIngredientSlugs("");
            r.setIngredientRoles("");
            r.setAllergens("");
            r.setDiets("");
            r.setFlavors("");
            r.setCostPerServingKrw(null);
            r.setNutritionAuto(false);
            return;
        }
        List<RecipeDtos.Ingredient> ings = r.getIngredients() == null ? List.of() : r.getIngredients();
        List<AnalyzeLine> lines = new ArrayList<>();
        for (RecipeDtos.Ingredient i : ings) lines.add(new AnalyzeLine(i.name(), i.grams(), i.household()));
        int servings = Math.max(1, r.getServings());
        IngredientService.Computed c = ingredients.compute(lines, servings);

        // 재료 줄에 사전 slug 연결(크리에이터가 직접 고른 slug가 사전에 있으면 그것을 존중)
        List<RecipeDtos.Ingredient> linked = new ArrayList<>(ings.size());
        List<String> slugs = new ArrayList<>();
        boolean changed = false;
        for (int k = 0; k < ings.size(); k++) {
            RecipeDtos.Ingredient i = ings.get(k);
            String slug = i.ingredientSlug() != null && ingredients.find(i.ingredientSlug()).isPresent() ? i.ingredientSlug() : c.slugs().get(k);
            if (!Objects.equals(slug, i.ingredientSlug())) { i = i.withSlug(slug); changed = true; }
            linked.add(i);
            if (slug != null && !slugs.contains(slug)) slugs.add(slug);
        }
        if (changed) r.setIngredients(linked);
        // v5 재료 무게(주재료·부재료·양념·고명·선택) — '지금 만들 수 있는 요리'가 빠르게 맞추도록 미리 계산
        r.setIngredientRoles(com.sotdam.api.pantry.CookRules.encode(
                com.sotdam.api.pantry.CookRules.inferRoles(linked, slug -> ingredients.find(slug).orElse(null))));
        r.setIngredientSlugs(slugs.isEmpty() ? "" : "|" + String.join("|", slugs) + "|");
        var a = c.analysis();
        r.setAllergens(a.allergens().isEmpty() ? "" : "|" + String.join("|", a.allergens()) + "|");
        r.setDiets(a.diets().isEmpty() ? "" : "|" + String.join("|", a.diets()) + "|");
        r.setCostPerServingKrw(c.costTotalKrw() == null ? null : roundTo10(c.costTotalKrw() / (double) servings));
        if (r.getCourse() == null || r.getCourse().isBlank()) r.setCourse(inferCourse(r, slugs));

        RecipeDtos.Nutrition n = r.getNutrition();
        boolean auto = n == null || IngredientService.ANALYSIS_SOURCE.equals(n.source());
        if (auto && a.totals().kcal() > 0 && a.unmatched().size() * 2 <= Math.max(1, ings.size())) {
            var t = a.totals();
            r.setNutrition(new RecipeDtos.Nutrition((int) Math.round(t.kcal()), t.carbs(), t.protein(), t.fat(), (int) Math.round(t.sodiumMg()),
                    IngredientService.ANALYSIS_SOURCE));
            r.setNutritionAuto(true);
        } else if (auto && n != null) { // 재료가 바뀌어 계산할 수 없게 되면 예전 자동값을 지운다
            r.setNutrition(null);
            r.setNutritionAuto(false);
        } else {
            r.setNutritionAuto(false);
        }
        // v4(S2) 페어링용 맛 태그 — 영양까지 정해진 뒤에 계산
        r.setFlavors(com.sotdam.api.brew.Flavors.encode(com.sotdam.api.brew.Flavors.derive(r,
                slug -> ingredients.find(slug).map(DiscoveryDtos.IngredientInfo::group).orElse(null))));
        // 테마(출처가 붙인 것 + 제목·분류·지역 규칙)
        r.setThemes(com.sotdam.api.recipe.RecipeThemes.encode(com.sotdam.api.recipe.RecipeThemes.derive(r, null)));
    }

    static int roundTo10(double v) { return (int) (Math.round(v / 10.0) * 10); }

    /** 식단 역할 추정: 제목 낱말 → 분류·재료 순 */
    static String inferCourse(Recipe r, List<String> slugs) {
        boolean alcohol = r.getSteps() != null && r.getSteps().stream().anyMatch(s -> s.safety() != null && s.safety().contains("ALCOHOL"));
        return inferCourse(r.getTitle(), r.getCategory(), alcohol, slugs);
    }

    /** 제목·분류만으로 식단 역할 추정(레시피 가져오기 초안에도 쓴다) */
    public static String inferCourse(String title, String category, boolean alcohol, List<String> slugs) {
        String t = title == null ? "" : title.replace(" ", "");
        if (alcohol || has(t, "막걸리", "동동주", "와인", "주스", "녹차", "홍차", "보리차", "밀크티", "음료", "에이드", "라테", "스무디", "콤부차", "크바스", "식혜", "수정과")) return "DRINK";
        if (has(t, "매실청", "유자청", "레몬청", "생강청", "자몽청", "잼", "장아찌", "피클", "절임", "마멀레이드", "콩포트")) return "PRESERVE";
        if (has(t, "김치", "깍두기", "나물", "무침", "볶음", "조림", "파전", "김치전", "감자전", "부침", "겉절이", "장조림", "멸치볶음") && !has(t, "볶음밥", "볶음면", "볶음우동"))
            return "SIDE";
        if (has(t, "밥", "덮밥", "죽", "리조또", "리소토", "김밥", "주먹밥", "비빔밥", "오니기리", "파에야", "필라프")) return "RICE";
        if (has(t, "면", "국수", "파스타", "스파게티", "카르보나라", "라멘", "우동", "소바", "쌀국수", "냉면", "라자냐", "뇨키")) return "NOODLE";
        if (has(t, "찌개", "국", "탕", "전골") && !has(t, "탕수육")) return "SOUP";
        if (has(t, "전골", "수프", "스프", "스튜", "차우더", "미소시루", "포토푀")) return "SOUP";
        if (has(t, "샐러드")) return "SALAD";
        if (has(t, "소스", "드레싱", "양념장", "페스토", "살사", "마요")) return "SAUCE";
        if ("BAKING".equals(category))
            return has(t, "쿠키", "케이크", "타르트", "마카롱", "머핀", "스콘", "브라우니", "파이", "푸딩", "마들렌", "피낭시에", "디저트") ? "DESSERT" : "BREAD";
        if (has(t, "푸딩", "아이스크림", "젤리", "양갱", "디저트", "떡", "약과", "식혜")) return "DESSERT";
        if ("FERMENTATION".equals(category)) return slugs.contains("kimchi") || slugs.contains("napa-cabbage") ? "SIDE" : "PRESERVE";
        return "MAIN";
    }

    private static boolean has(String t, String... words) {
        for (String w : words) if (t.contains(w)) return true;
        return false;
    }

    /** 사전이 바뀌었을 때 모든 레시피를 다시 계산(수천 건 규모까지는 동기로 충분) */
    @Transactional
    public int recomputeAll() {
        int n = 0;
        for (Recipe r : recipes.findByTextLanguageIsNull()) {
            derive(r);
            n++;
        }
        return n;
    }
}
