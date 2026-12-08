package com.sotdam.api.pantry;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.sotdam.api.recipe.RecipeDtos;
import java.util.List;

/** v5 계약(packages/shared/src/v5.ts) 모양 그대로 */
public final class PantryDtos {
    private PantryDtos() {}

    public static final List<String> ZONES = List.of("FRIDGE", "FREEZER", "ROOM", "SEASONING");
    public static final List<String> UNITS = List.of("g", "kg", "ml", "L", "개", "큰술", "작은술", "컵", "줌", "모", "대", "쪽");
    public static final List<String> ROLES = List.of("MAIN", "SUB", "SEASONING", "GARNISH", "OPTIONAL");
    public static final List<String> BASIC_SEASONINGS = List.of("소금", "후추", "물", "설탕", "식용유", "간장");
    public static final List<String> COMMON_SEASONINGS = List.of(
            "소금", "설탕", "후추", "간장", "국간장", "된장", "고추장", "고춧가루", "식초", "참기름", "들기름", "식용유", "올리브유",
            "다진 마늘", "맛술", "물엿", "올리고당", "굴소스", "버터", "케첩", "마요네즈", "머스터드", "꿀", "카레 가루", "깨");

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PantryEntry(String name, String slug, String zone, Double qty, String unit, String bestBefore) {}

    public record Candidate(String slug, String name) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PantryRecognize(String input, String slug, String name, String zone, double confidence, List<Candidate> candidates) {}

    public record SubstituteView(String name, String ratio, String note) {}

    /** enough는 모를 때도 null로 내려 준다(계약: boolean | null) */
    public record IngredientMatch(String name, String amountText, String role, String status, String via, String matchedWith,
                                  SubstituteView substitute, Boolean enough, Boolean expiringSoon, Integer priceKrw) {}

    public record Counts(int have, int substitute, int staple, int missing, int total) {}

    public record CookableRecipe(RecipeDtos.RecipeCard recipe, String tier, int score, double mainCoverage, Counts counts,
                                 List<IngredientMatch> ingredients, Integer missingCostKrw, List<String> usesExpiring, String reason,
                                 ReasonParts reasonParts) {}

    /**
     * reason 문장의 재료(다른 언어 화면이 직접 문장을 만들 때 쓴다).
     * code: READY(가진 재료로 바로) · READY_SUBS(대체해서 주재료 모두) · ALMOST(조금만 사면) · SHOPPING(더 사야 함)
     * missing/missingAmounts: ALMOST는 빠진 재료 전부(양은 모호하면 ""), SHOPPING은 빠진 주재료(없으면 빠진 재료 전부)
     */
    public record ReasonParts(String code, List<String> missing, List<String> missingAmounts, int missingCount,
                              int mainTotal, int mainCovered, String subFrom, String subTo, int moreSubs,
                              String shortOf, List<String> expiring) {}

    public record CookableQuery(List<PantryEntry> items, Boolean useSaved, Boolean includeInventory, Boolean assumeBasics,
                                Boolean allowSubstitutes, Integer maxMissing, Integer servings, Integer maxMinutes, String category,
                                String country, List<String> diets, List<String> allergenFree, List<String> exclude, Integer limit,
                                // v6: 음식 종류(course) · 조리법 · 출처(PUBLIC|CREATOR) 거르기
                                String course, String cookingMethod, String source) {
        public CookableQuery(List<PantryEntry> items, Boolean useSaved, Boolean includeInventory, Boolean assumeBasics,
                             Boolean allowSubstitutes, Integer maxMissing, Integer servings, Integer maxMinutes, String category,
                             String country, List<String> diets, List<String> allergenFree, List<String> exclude, Integer limit) {
            this(items, useSaved, includeInventory, assumeBasics, allowSubstitutes, maxMissing, servings, maxMinutes, category, country,
                    diets, allergenFree, exclude, limit, null, null, null);
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record BestBuy(String name, String slug, int unlocks, List<Long> recipeIds, Integer priceKrw) {}

    public record CookableResult(List<PantryRecognize> recognized, List<String> unrecognized, List<CookableRecipe> ready,
                                 List<CookableRecipe> almost, List<CookableRecipe> shopping, List<BestBuy> bestBuys,
                                 int analyzedRecipes, List<String> basicsAssumed) {}

    public record RecognizeBody(List<String> inputs) {}

    public record EntriesBody(List<PantryEntry> items) {}
}
