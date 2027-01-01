package com.sotdam.api.publicdata;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.sotdam.api.recipe.RecipeDtos;
import java.util.List;
import java.util.Map;

/**
 * tools/import/prepare_public_recipes.py 가 만드는 정규화 파일(resources/import/public-recipes.json)의 모양.
 * 파일 머리(sources·summary·dropped·skipped)는 마스터 콘솔 현황에 그대로 쓴다.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PublicRecipeFile(Integer format, List<SourceMeta> sources, Map<String, SourceSummary> summary, List<Dropped> dropped,
                               List<Skipped> skipped, List<Item> recipes) {

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SourceMeta(String key, String kind, String name, String url, String license, String attribution) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SourceSummary(int input, int kept, int droppedDuplicates, Map<String, Integer> skipped) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Dropped(String id, String keptId, String title) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Skipped(String id, String reason) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Item(String originalId, String sourceKey, String title, String summary, String country, String category, String course,
                       String cookingMethod, String level, Integer minutes, Boolean minutesEstimated, Integer servings, Integer officialKcal,
                       Boolean adultOnly, String cover, List<Ing> ingredients, List<StepIn> steps, List<String> tips, Source source,
                       RecipeDtos.Original original, String hash,
                       // 나라 안 지역(원본에 있을 때) · 출처 테마(RecipeThemes.CODES)
                       String region, List<String> themes,
                       // 출처가 밝힌 1인분 영양(식약처·USDA 등). 있으면 재료로 계산한 추정치 대신 쓴다
                       OfficialNutrition officialNutrition,
                       // cover 가 위키미디어 공용 '참고 사진'일 때 저작자·라이선스·원본 주소
                       CoverCreditIn coverCredit,
                       // 번역하지 않은 원문 레시피의 본문 언어(한국어면 없음)
                       String textLanguage) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CoverCreditIn(String author, String license, String licenseUrl, String sourceUrl, String site, String match, String dish) {}

    /** 1인분 기준 공식 영양 — kcal·탄수화물·단백질·지방(g)·나트륨(mg) */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record OfficialNutrition(Integer kcal, Double carbs, Double protein, Double fat, Integer sodiumMg) {}

    /** amount = 원문 양(예: "100g(1/2개)"), grams = g으로 바꾼 값(모르면 null), group = 원문 묶음(양념장·장식…), role = 정해진 무게(선택) */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Ing(String name, String amount, Double grams, String note, String group, String role) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    /** image: 서버 안 사진 경로(/seed/public/...) — 있을 때만 */
    public record StepIn(String text, Integer timerSeconds, String image) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Source(String kind, String name, String url, String license, String attribution, String originalId, String originalLanguage) {}

    /** recipes 를 뺀 머리(실행 기록에 남긴다) */
    public PublicRecipeFile header() { return new PublicRecipeFile(format, sources, summary, dropped, skipped, null); }
}
