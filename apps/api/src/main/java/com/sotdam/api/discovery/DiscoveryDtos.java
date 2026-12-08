package com.sotdam.api.discovery;

import com.sotdam.api.recipe.RecipeDtos;
import java.util.List;
import java.util.Map;

/** packages/shared/src/v3.ts 의 재료 사전·제철·랭킹·가이드·영양 분석 계약과 1:1. */
public final class DiscoveryDtos {
    private DiscoveryDtos() {}

    public record Nutrition100g(double kcal, double carbs, double protein, double fat, double sodiumMg) {
        public static final Nutrition100g ZERO = new Nutrition100g(0, 0, 0, 0, 0);
    }

    public record Substitute(String name, String slug, String ratio, String note) {}

    public record IngredientInfo(String slug, String name, Map<String, List<String>> aliases, String group, List<String> allergens,
                                 List<String> diets, Nutrition100g per100g, Integer pricePer100gKrw, Map<String, Double> gramsPerUnit,
                                 List<Integer> seasonMonths, List<String> prep, List<String> storage, List<Substitute> substitutes,
                                 String source) {}

    /** 분석 입력 한 줄: grams가 있으면 그것을, 없으면 household("1컵", "2큰술", "1/2개")를 그램으로 바꾼다. */
    public record AnalyzeLine(String name, Double grams, String household) {}

    public record AnalyzeRequest(List<AnalyzeLine> lines, Integer servings) {}

    public record AnalysisLine(String input, String matched, double grams, double kcal) {}

    public record NutritionAnalysis(Nutrition100g totals, Nutrition100g perServing, List<String> allergens, List<String> diets,
                                    List<AnalysisLine> lines, List<String> unmatched, String source) {}

    public record SolarTerm(String name, String date, String hanja, String description, List<String> foods, String code) {}

    public record GuideCard(String slug, String type, String title, String summary, String coverUrl, String region, int minutes,
                            List<String> tags, Boolean adultOnly) {}

    public record GuideSection(String heading, String text, String imageUrl, String videoUrl, String tip) {}

    public record Guide(String slug, String type, String title, String summary, String coverUrl, String region, int minutes,
                        List<String> tags, Boolean adultOnly, List<GuideSection> sections, List<RecipeDtos.RecipeCard> relatedRecipes,
                        List<String> sources, String updatedAt, String status, List<Long> relatedRecipeIds) {}

    public record GuideInput(String slug, String type, String title, String summary, String coverUrl, String region, Integer minutes,
                             List<String> tags, List<GuideSection> sections, List<String> sources, String status,
                             List<Long> relatedRecipeIds) {}

    public record SeasonalFeed(int month, List<SolarTerm> solarTerms, List<IngredientInfo> ingredients,
                               List<RecipeDtos.RecipeCard> recipes, List<GuideCard> guides,
                               // v4(S2) 이 달의 절기·명절 음료(술은 성인만)
                               List<com.sotdam.api.brew.SeasonalDrinks.SeasonalDrink> drinks,
                               // 농진청 「농식품 이달의 식재료」: 이 달의 식재료(고르는 법 등)와 이 달 추천 레시피
                               List<com.sotdam.api.publicdata.IngredientGuides.GuideView> monthFoods,
                               List<RecipeDtos.RecipeCard> monthRecipes,
                               com.sotdam.api.publicdata.IngredientGuides.Source monthSource) {}

    public record RankingEntry(int rank, Integer delta, RecipeDtos.RecipeCard recipe) {}

    public record ProductNutrition(double kcal, double carbs, double protein, double fat, double sodiumMg, String per) {}
}
