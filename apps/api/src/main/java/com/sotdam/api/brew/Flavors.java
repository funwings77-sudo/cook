package com.sotdam.api.brew;

import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/**
 * v4 B1: 재료로 레시피 맛 태그(FlavorTag)를 정한다 — 페어링용. 규칙은 단순하고 눈에 보이게:
 * 재료 사전 slug 묶음 + 그 재료가 전체 무게에서 차지하는 비율 + 1인분 영양(있으면) + 제목 낱말.
 * RecipeDerivation(레시피 저장 훅)이 부른다. 결과 순서는 계약의 FlavorTag 순서.
 */
public final class Flavors {
    private Flavors() {}

    public static final List<String> TAGS = List.of("SPICY", "SALTY", "OILY", "SWEET", "SOUR", "UMAMI", "SMOKY", "LIGHT", "RICH");
    public static final Map<String, String> LABEL = Map.of("SPICY", "매운맛", "SALTY", "짭짤한 맛", "OILY", "기름진 맛", "SWEET", "단맛",
            "SOUR", "새콤한 맛", "UMAMI", "감칠맛", "SMOKY", "불향·훈연 향", "LIGHT", "담백한 맛", "RICH", "진하고 묵직한 맛");

    static final Set<String> SPICY = Set.of("gochujang", "gochugaru", "chili-pepper");
    static final Set<String> SALTY = Set.of("soy-sauce", "doenjang", "gochujang", "fish-sauce", "saeujeot", "bacon", "ham", "sausage", "parmesan",
            "cheese", "laver", "canned-tuna", "oyster-sauce", "kimchi", "fish-cake", "dried-anchovy");
    static final Set<String> FATTY = Set.of("cooking-oil", "sesame-oil", "perilla-oil", "olive-oil", "butter", "cream", "mayonnaise", "pork-belly",
            "bacon", "sausage", "cheese", "mozzarella");
    static final Set<String> SWEETENER = Set.of("sugar", "brown-sugar", "honey", "oligo-syrup", "ketchup", "dark-chocolate", "cocoa", "mirin",
            "red-bean", "jujube", "chestnut", "sweet-potato", "kabocha");
    static final Set<String> SOUR = Set.of("vinegar", "wine-vinegar", "lemon", "yogurt", "maesil", "kimchi", "sourdough-starter", "yuja");
    static final Set<String> UMAMI = Set.of("doenjang", "soy-sauce", "kelp", "shiitake", "enoki", "oyster-mushroom", "dried-anchovy", "fish-sauce",
            "oyster-sauce", "parmesan", "cheese", "tomato", "saeujeot", "beef", "clam", "mussel", "oyster", "laver", "miyeok");
    static final Set<String> SMOKY = Set.of("bacon", "ham", "sausage");
    static final Set<String> DAIRY_FAT = Set.of("butter", "cream", "cheese", "mozzarella", "parmesan", "egg-yolk");

    /** groupOf: 재료 사전 slug → 분류(GRAIN, MEAT, FRUIT …), 모르면 null */
    public static List<String> derive(Recipe r, Function<String, String> groupOf) {
        List<RecipeDtos.Ingredient> ings = r.getIngredients() == null ? List.of() : r.getIngredients();
        String title = r.getTitle() == null ? "" : r.getTitle().replace(" ", "");
        double total = 0;
        for (RecipeDtos.Ingredient i : ings) total += grams(i);
        double totalG = total;
        Set<String> slugs = new HashSet<>();
        for (RecipeDtos.Ingredient i : ings) if (i.ingredientSlug() != null) slugs.add(i.ingredientSlug());

        Function<Set<String>, Double> share = set -> {
            if (totalG <= 0) return slugs.stream().anyMatch(set::contains) ? 1.0 : 0.0;
            double g = 0;
            for (RecipeDtos.Ingredient i : ings) if (i.ingredientSlug() != null && set.contains(i.ingredientSlug())) g += grams(i);
            return g / totalG;
        };
        Function<String, Double> groupShare = group -> {
            double g = 0;
            for (RecipeDtos.Ingredient i : ings)
                if (i.ingredientSlug() != null && group.equals(groupOf.apply(i.ingredientSlug())) && !"chicken-breast".equals(i.ingredientSlug())) g += grams(i);
            return totalG <= 0 ? 0 : g / totalG;
        };

        int servings = Math.max(1, r.getServings());
        RecipeDtos.Nutrition n = r.getNutrition();
        Double kcal = n == null ? null : n.kcal() / (double) servings;
        Double fat = n == null ? null : n.fat() / servings;
        Double sodium = n == null ? null : n.sodiumMg() / (double) servings;

        boolean whiteKimchi = has(title, "백김치", "물김치", "동치미");
        Set<String> out = new HashSet<>();
        if (slugs.stream().anyMatch(SPICY::contains) || (slugs.contains("kimchi") && !whiteKimchi) || has(title, "매운", "얼큰", "마라", "불닭", "떡볶이"))
            out.add("SPICY");
        if (share.apply(SALTY) >= 0.02 || (sodium != null && sodium >= 1200)) out.add("SALTY");
        if (share.apply(FATTY) >= 0.03 || (fat != null && fat >= 25) || has(title, "튀김", "부침", "볶음", "튀긴", "까스", "커틀릿", "파전", "전병"))
            out.add("OILY");
        if (share.apply(SWEETENER) >= 0.04 || groupShare.apply("FRUIT") >= 0.15 || "DESSERT".equals(r.getCourse())) out.add("SWEET");
        if (share.apply(SOUR) >= 0.02) out.add("SOUR");
        if (share.apply(UMAMI) >= 0.02 || slugs.stream().filter(UMAMI::contains).count() >= 2) out.add("UMAMI");
        if (slugs.stream().anyMatch(SMOKY::contains) || has(title, "훈제", "숯불", "직화", "바비큐", "그릴", "석쇠")) out.add("SMOKY");
        if (groupShare.apply("MEAT") >= 0.15 || share.apply(DAIRY_FAT) >= 0.08 || (kcal != null && kcal >= 650)) out.add("RICH");
        if (!out.contains("RICH") && !out.contains("OILY") && (kcal == null || kcal < 500)) out.add("LIGHT");

        List<String> ordered = new ArrayList<>();
        for (String t : TAGS) if (out.contains(t)) ordered.add(t);
        return ordered;
    }

    public static String encode(List<String> tags) { return tags.isEmpty() ? "" : "|" + String.join("|", tags) + "|"; }

    public static String label(String tag) { return LABEL.getOrDefault(tag, tag); }

    private static double grams(RecipeDtos.Ingredient i) { return i.grams() == null || i.grams() < 0 ? 0 : i.grams(); }

    private static boolean has(String t, String... words) {
        for (String w : words) if (t.contains(w)) return true;
        return false;
    }
}
