package com.sotdam.api.recipe;

import com.sotdam.api.common.Chosung;
import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import org.hibernate.annotations.Formula;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "recipes")
@EntityListeners(RecipeIndex.Listener.class)
@Getter
@Setter
public class Recipe {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String slug;
    private Long creatorId;
    private String title;
    private String titleChosung;
    private String summary;
    private String country;
    private String category;     // COOKING | BAKING | FERMENTATION
    private String difficulty;   // EASY | MEDIUM | CHALLENGE
    private int totalMinutes;
    private int servings;
    private String coverUrl;

    /** 목록 정렬용: 사진이 있으면 1(사진 있는 레시피를 먼저 보여 준다). 읽기 전용 계산 열 */
    @Formula("case when cover_url is null or cover_url = '' then 0 else 1 end")
    @Setter(lombok.AccessLevel.NONE)
    private int hasCover;
    private String accessType;   // FREE | PREMIUM | PAID
    private Long priceKrw;
    private boolean verified;
    private boolean adultOnly;
    private String status;       // DRAFT | REVIEW | PUBLISHED | REJECTED | HIDDEN
    private String rejectReason;
    private long ratingSum;
    private int ratingCount;
    private int cookCount;
    private String ingredientNames = "";
    @Convert(converter = RecipeJson.Ingredients.class)
    @Column(name = "ingredients_json")
    private List<RecipeDtos.Ingredient> ingredients = new ArrayList<>();
    @Convert(converter = RecipeJson.Steps.class)
    @Column(name = "steps_json")
    private List<RecipeDtos.Step> steps = new ArrayList<>();
    @Convert(converter = JsonConverters.StringMap.class)
    @Column(name = "advanced_json")
    private Map<String, String> advanced;
    @Convert(converter = RecipeJson.NutritionConv.class)
    @Column(name = "nutrition_json")
    private RecipeDtos.Nutrition nutrition;
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "sources_json")
    private List<String> sources = new ArrayList<>();
    private Instant pledgedAt;
    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();
    private Instant publishedAt;
    // v3(B1): 재료 사전으로 자동 계산 — discovery.RecipeDerivation 이 저장 직전에 채운다
    private String allergens = "";        // |EGG|MILK|
    private String diets = "";            // |VEGAN|GLUTEN_FREE|
    private Integer costPerServingKrw;
    private String course;                // RICE | SOUP | SIDE ...
    private boolean nutritionAuto;
    private String ingredientSlugs = "";  // |tofu|garlic|
    // v4(S2): 페어링용 맛 태그(재료로 자동 판정) |SPICY|OILY|
    private String flavors = "";
    // v4(S1): 향토 지역 · 레시피 도구 · 브랜드 협찬 표시(표시광고 — 협찬 레시피 제출 때 붙고 지우지 않음)
    private String region;
    // 테마 |LOCAL|PRECISION|FESTIVE|ONE_BOWL|PRESERVE|KIMCHI|SCHOOL|HEALTHY| — RecipeThemes 가 저장 직전에 채운다
    private String themes = "";
    private String tools = "";            // |무쇠팬|냄비|
    /** 사람이 찍은 단계 사진이 한 장이라도 있는지(검색 거르기용, AI 그림 #ai 은 세지 않는다) — 저장할 때 채운다 */
    @Setter(lombok.AccessLevel.NONE)
    private boolean stepPhotos;
    private Long sponsorBriefId;
    private String sponsorBrand;
    // v5: 재료 줄마다 무게(MAIN|SUB|SEASONING|GARNISH|OPTIONAL)를 재료 순서대로 |로 이은 것 — RecipeDerivation 이 채운다
    private String ingredientRoles = "";
    // v6: 공개 레시피 출처(크리에이터 레시피는 모두 null) · 공식 열량 · 조리법 · 팁 · 원문(번역 레시피)
    private String sourceKind;            // PUBLIC_DATA | PUBLIC_DOMAIN
    private String sourceName;
    private String sourceUrl;
    private String sourceLicense;
    private String sourceAttribution;
    private String sourceOriginalId;      // KR-MFDS-00018 · WD-BASED-…
    private String sourceHash;
    private String originalLanguage;
    /** 본문(제목·재료·단계)의 언어. null = 한국어. 번역하지 않고 원문 그대로 넣은 공개 레시피에만 있다(재료 사전으로 알레르기·식단을 확인하지 못한다) */
    private String textLanguage;
    @Convert(converter = RecipeJson.CoverCreditConv.class)
    @Column(name = "cover_credit_json")
    private RecipeDtos.CoverCredit coverCredit;     // 참고 사진(위키미디어 공용)의 저작자·라이선스
    @Convert(converter = RecipeJson.OriginalConv.class)
    @Column(name = "original_json")
    private RecipeDtos.Original original;
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "tips_json")
    private List<String> tips = new ArrayList<>();
    private boolean minutesEstimated;
    private Integer officialKcal;         // 식약처 공식 1인분 열량
    private String cookingMethod;         // BOIL | STIR_FRY | STEAM | GRILL | FRY | OTHER
    private Integer kcalPerServing;       // 공식 열량, 없으면 nutrition ÷ 인원 — 저장할 때 계산(거르기·정렬용)

    /** 번역하지 않은 원문 레시피인지 — 재료를 확인하지 못하므로 알레르기·식단·재고 맞추기·추천 식단에서 뺀다 */
    public boolean isUntranslated() { return textLanguage != null; }

    public boolean isPublicSource() { return sourceKind != null; }

    /** 1인분 열량: 공식 열량 → 영양(전체) ÷ 인원 → 모름 */
    public static Integer kcalPerServingOf(Integer official, RecipeDtos.Nutrition n, int servings) {
        if (official != null && official > 0) return official;
        if (n == null || n.kcal() <= 0) return null;
        return Math.round((float) n.kcal() / Math.max(1, servings));
    }

    public List<String> toolList() { return codes(tools); }
    public void toolList(List<String> list) {
        tools = list == null || list.isEmpty() ? "" : list.stream().map(String::trim).filter(x -> !x.isEmpty() && !x.contains("|")).distinct()
                .collect(Collectors.joining("|", "|", "|"));
    }

    /** 저장 직전 파생 필드 계산 훅(discovery 패키지가 설치). 색인이 준비되지 않았으면 아무것도 하지 않는다. */
    public static volatile java.util.function.Consumer<Recipe> deriver;

    public List<String> allergenList() { return codes(allergens); }
    public List<String> dietList() { return codes(diets); }
    public List<String> flavorList() { return codes(flavors); }
    public List<String> themeList() { return codes(themes); }
    private static List<String> codes(String s) {
        return s == null ? List.of() : java.util.Arrays.stream(s.split("[|]")).filter(x -> !x.isBlank()).toList();
    }

    @PrePersist
    @PreUpdate
    void index() {
        var d = deriver;
        if (d != null) d.accept(this);
        titleChosung = Chosung.of(title);
        ingredientNames = ingredients.stream().map(i -> i.name().toLowerCase()).collect(Collectors.joining("|", "|", "|"));
        stepPhotos = steps.stream().map(RecipeDtos.Step::imageUrl).anyMatch(u -> u != null && !u.isBlank() && !u.endsWith("#ai"));
        kcalPerServing = kcalPerServingOf(officialKcal, nutrition, servings);
        updatedAt = Instant.now();
    }

    public double rating() { return ratingCount == 0 ? 0 : Math.round(ratingSum * 10.0 / ratingCount) / 10.0; }
}
