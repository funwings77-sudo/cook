package com.sotdam.api.recipe;

import com.sotdam.api.common.Chosung;
import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "recipes")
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
    private String tools = "";            // |무쇠팬|냄비|
    private Long sponsorBriefId;
    private String sponsorBrand;
    // v5: 재료 줄마다 무게(MAIN|SUB|SEASONING|GARNISH|OPTIONAL)를 재료 순서대로 |로 이은 것 — RecipeDerivation 이 채운다
    private String ingredientRoles = "";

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
        updatedAt = Instant.now();
    }

    public double rating() { return ratingCount == 0 ? 0 : Math.round(ratingSum * 10.0 / ratingCount) / 10.0; }
}
