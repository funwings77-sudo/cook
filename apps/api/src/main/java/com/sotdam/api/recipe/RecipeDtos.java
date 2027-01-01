package com.sotdam.api.recipe;

import java.util.List;
import java.util.Map;

/** packages/shared/src/types.ts 와 1:1 대응하는 응답·요청 모델. */
public final class RecipeDtos {
    private RecipeDtos() {}

    /** role(v5, 선택): 크리에이터가 직접 정한 재료 무게 MAIN|SUB|SEASONING|GARNISH|OPTIONAL — 비면 서버가 추정한다 */
    public record Ingredient(String name, String household, Double grams, String note, Long sponsoredProductId, String ingredientSlug, String role) {
        /** v3 이전 모양(재료 사전 연결 없음) — ingredientSlug는 저장할 때 자동으로 채워진다 */
        public Ingredient(String name, String household, Double grams, String note, Long sponsoredProductId) {
            this(name, household, grams, note, sponsoredProductId, null, null);
        }
        public Ingredient(String name, String household, Double grams, String note, Long sponsoredProductId, String ingredientSlug) {
            this(name, household, grams, note, sponsoredProductId, ingredientSlug, null);
        }
        public Ingredient withSlug(String slug) { return new Ingredient(name, household, grams, note, sponsoredProductId, slug, role); }
    }

    /** imageUrl: 단계 사진(공개 레시피 출처 사진의 사본 — 없으면 null) */
    public record Step(int order, String text, List<String> needs, Integer timerSeconds, String timerLabel,
                       List<String> safety, String loopVideoUrl, String imageUrl) {}

    public record Nutrition(int kcal, double carbs, double protein, double fat, int sodiumMg, String source) {}

    public record CreatorSummary(long id, String displayName, String handle, String avatarUrl, boolean verified, String kind) {}

    public record RecipeCard(long id, String slug, String title, String country, String category, String level, int minutes,
                             String coverUrl, String access, Long priceKrw, boolean verified, boolean adultOnly, double rating,
                             CreatorSummary creator, Integer haveCount, int totalIngredients, String status,
                             // v3(B1) 재료 사전 자동 계산 · costTotalKrw는 검색에 servings(인원)를 줬을 때만
                             Integer costPerServingKrw, List<String> allergens, List<String> diets, String course, Integer costTotalKrw,
                             // v4(S1) 향토 지역 · 협찬 표시('광고')
                             String region, SponsorLabel sponsor,
                             // v4(S2) 페어링용 맛 태그(재료로 자동 판정)
                             List<String> flavors,
                             // v6 공개 레시피 출처 · 공식 1인분 열량(식약처) · 조리법
                             RecipeSource source, Integer officialKcal, String cookingMethod,
                             // 테마(향토요리·정밀 레시피…)
                             List<String> themes) {}

    /** v6: 레시피 출처(공개 데이터·퍼블릭 도메인). 크리에이터 레시피는 null. translated = 영어 원문을 솥담이 번역한 레시피 */
    public record RecipeSource(String kind, String name, String license, String url, String attribution, Boolean translated,
                               CoverCredit coverCredit,
                               // 번역하지 않은 원문 레시피의 본문 언어(한국어 본문이면 null)
                               String textLanguage) {
        public static RecipeSource of(Recipe r) {
            if (r.getSourceKind() == null) return null;
            boolean tr = r.getTextLanguage() == null && r.getOriginalLanguage() != null && !"ko".equals(r.getOriginalLanguage());
            return new RecipeSource(r.getSourceKind(), r.getSourceName(), r.getSourceLicense(), r.getSourceUrl(), r.getSourceAttribution(), tr ? Boolean.TRUE : null,
                    r.getCoverUrl() == null ? null : r.getCoverCredit(), r.getTextLanguage());
        }
    }

    /** 대표 사진이 '참고 사진'(같은 요리의 자유 라이선스 사진)일 때 저작자·라이선스·원본 주소 — 화면에 함께 보여 준다 */
    public record CoverCredit(String author, String license, String licenseUrl, String sourceUrl, String site,
                              // SAME = 같은 요리 사진 · SIMILAR = 비슷한 요리(dish) 사진 · AI = AI로 만든 이미지
                              String match, String dish) {}

    /** v6: 번역 레시피의 원문('원문 보기') */
    public record Original(String language, String title, List<String> ingredients, List<String> steps) {}

    /** v4(S1): 브랜드 협찬 레시피 표시(표시광고법상 '광고' 표기) */
    public record SponsorLabel(String brand, String label, long briefId) {
        public static SponsorLabel of(Recipe r) {
            return r.getSponsorBriefId() == null ? null : new SponsorLabel(r.getSponsorBrand() == null ? "브랜드" : r.getSponsorBrand(), "광고", r.getSponsorBriefId());
        }
    }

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
                               Boolean nutritionAuto, PerServing perServing,
                               // v4(S1)
                               String region, SponsorLabel sponsor,
                               // v4(S2)
                               List<String> flavors,
                               // v6
                               RecipeSource source, Integer officialKcal, String cookingMethod, Original original, List<String> tips,
                               Boolean minutesEstimated,
                               // 테마
                               List<String> themes) {}

    /** 스튜디오 작성·수정 요청 */
    public record RecipeInput(String title, String summary, String country, String category, String level, Integer minutes,
                              Integer servings, String coverUrl, String access, Long priceKrw, Boolean adultOnly,
                              List<Ingredient> ingredients, List<Step> steps, Map<String, String> advanced,
                              Nutrition nutrition, List<String> sources, String course,
                              // v4(S1) 레시피 도구(선택, 계약 추가 필드)
                              List<String> tools) {}
}
