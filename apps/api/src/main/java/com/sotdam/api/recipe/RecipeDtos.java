package com.sotdam.api.recipe;

import java.util.List;
import java.util.Map;

/** packages/shared/src/types.ts 와 1:1 대응하는 응답·요청 모델. */
public final class RecipeDtos {
    private RecipeDtos() {}

    public record Ingredient(String name, String household, Double grams, String note, Long sponsoredProductId, String ingredientSlug) {
        /** v3 이전 모양(재료 사전 연결 없음) — ingredientSlug는 저장할 때 자동으로 채워진다 */
        public Ingredient(String name, String household, Double grams, String note, Long sponsoredProductId) {
            this(name, household, grams, note, sponsoredProductId, null);
        }
        public Ingredient withSlug(String slug) { return new Ingredient(name, household, grams, note, sponsoredProductId, slug); }
    }

    public record Step(int order, String text, List<String> needs, Integer timerSeconds, String timerLabel,
                       List<String> safety, String loopVideoUrl) {}

    public record Nutrition(int kcal, double carbs, double protein, double fat, int sodiumMg, String source) {}

    public record CreatorSummary(long id, String displayName, String handle, String avatarUrl, boolean verified, String kind) {}

    public record RecipeCard(long id, String slug, String title, String country, String category, String level, int minutes,
                             String coverUrl, String access, Long priceKrw, boolean verified, boolean adultOnly, double rating,
                             CreatorSummary creator, Integer haveCount, int totalIngredients, String status,
                             // v3(B1) 재료 사전 자동 계산 · costTotalKrw는 검색에 servings(인원)를 줬을 때만
                             Integer costPerServingKrw, List<String> allergens, List<String> diets, String course, Integer costTotalKrw) {}

    /** v3: 1인분 영양(nutrition ÷ servings) */
    public record PerServing(int kcal, double carbs, double protein, double fat, int sodiumMg) {}

    public record RecipeDetail(long id, String slug, String title, String country, String category, String level, int minutes,
                               String coverUrl, String access, Long priceKrw, boolean verified, boolean adultOnly, double rating,
                               CreatorSummary creator, Integer haveCount, int totalIngredients, String status,
                               String summary, int servings, List<Ingredient> ingredients, List<Step> steps, boolean locked,
                               Map<String, String> advanced, Nutrition nutrition, List<String> sources, String createdAt,
                               String rejectReason,
                               // v3(B1)
                               Integer costPerServingKrw, List<String> allergens, List<String> diets, String course,
                               Boolean nutritionAuto, PerServing perServing) {}

    /** 스튜디오 작성·수정 요청 */
    public record RecipeInput(String title, String summary, String country, String category, String level, Integer minutes,
                              Integer servings, String coverUrl, String access, Long priceKrw, Boolean adultOnly,
                              List<Ingredient> ingredients, List<Step> steps, Map<String, String> advanced,
                              Nutrition nutrition, List<String> sources, String course) {}
}
