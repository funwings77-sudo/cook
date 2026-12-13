package com.sotdam.api.discovery;

import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.discovery.DiscoveryDtos.*;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** v3 발견·지식: 재료 사전, 영양 분석, 가격 비교, 제철, 랭킹, 가이드(공개) + 판매자 상품 정보 + 마스터 편집. */
@RestController
@RequestMapping("/api/v1")
public class DiscoveryController {
    private final IngredientService ingredients;
    private final ProductInfoService productInfo;
    private final SeasonalService seasonal;
    private final RankingService ranking;
    private final GuideService guides;
    private final RecipeDerivation derivation;
    private final com.sotdam.api.recipe.RecipeIndex index;

    public DiscoveryController(IngredientService ingredients, ProductInfoService productInfo, SeasonalService seasonal, RankingService ranking,
                               GuideService guides, RecipeDerivation derivation, com.sotdam.api.recipe.RecipeIndex index) {
        this.ingredients = ingredients;
        this.productInfo = productInfo;
        this.seasonal = seasonal;
        this.ranking = ranking;
        this.guides = guides;
        this.derivation = derivation;
        this.index = index;
    }

    private static Long viewer() { return CurrentUser.idOptional().orElse(null); }

    // ───────── 재료 사전 ─────────

    @GetMapping("/ingredients")
    public List<IngredientInfo> searchIngredients(@RequestParam(required = false) String q, @RequestParam(defaultValue = "20") int size) {
        return ingredients.search(q, Math.min(size, 100));
    }

    public record PopularIngredient(String slug, String name, String group, long count) {}

    /** 레시피에 많이 쓰인 재료(공개 레시피 수 순) — 냉장고털기 '재료 고르기' 시트 */
    @GetMapping("/ingredients/popular")
    public List<PopularIngredient> popularIngredients(@RequestParam(defaultValue = "120") int size) {
        java.util.Map<String, long[]> counts = new java.util.HashMap<>();
        for (var r : index.published()) {
            if (r.adultOnly() || r.ingredientSlugs() == null) continue;
            for (String s : r.ingredientSlugs().split("\\|")) if (!s.isBlank()) counts.computeIfAbsent(s, k -> new long[1])[0]++;
        }
        List<PopularIngredient> out = new java.util.ArrayList<>();
        counts.forEach((slug, c) -> ingredients.find(slug).ifPresent(i -> out.add(new PopularIngredient(i.slug(), i.name(), i.group(), c[0]))));
        out.sort(java.util.Comparator.comparingLong(PopularIngredient::count).reversed().thenComparing(PopularIngredient::name));
        return out.subList(0, Math.min(out.size(), Math.max(1, Math.min(size, 300))));
    }

    @GetMapping("/ingredients/{slug}")
    public IngredientInfo ingredient(@PathVariable String slug) { return ingredients.get(slug); }

    @GetMapping("/ingredients/{slug}/products")
    public ProductInfoService.PriceCompare compare(@PathVariable String slug) { return productInfo.compare(slug, viewer()); }

    @PostMapping("/ingredients/analyze")
    public NutritionAnalysis analyze(@RequestBody AnalyzeRequest b) {
        return ingredients.analyze(b == null ? List.of() : b.lines(), b == null ? null : b.servings());
    }

    // ───────── 제철 · 랭킹 ─────────

    @GetMapping("/seasonal")
    public SeasonalFeed seasonal(@RequestParam(required = false) Integer month) { return seasonal.feed(month, viewer()); }

    @GetMapping("/recipes/ranking")
    public List<RankingEntry> ranking(@RequestParam(defaultValue = "WEEK") String period, @RequestParam(required = false) String category,
                                      @RequestParam(defaultValue = "20") int size) {
        return ranking.ranking(period, category, size, viewer());
    }

    // ───────── 가이드 ─────────

    @GetMapping("/guides")
    public List<GuideCard> guides(@RequestParam(required = false) String type, @RequestParam(required = false) String q) {
        return guides.list(type, q, viewer());
    }

    @GetMapping("/guides/{slug}")
    public Guide guide(@PathVariable String slug) { return guides.get(slug, viewer()); }

    // ───────── 판매자 상품 정보(스튜디오 — CREATOR·BUSINESS) ─────────

    @PutMapping("/studio/products/{id}/info")
    public CommerceController.ProductView productInfo(@PathVariable long id, @RequestBody ProductInfoService.InfoBody b) {
        return productInfo.updateInfo(CurrentUser.id(), id, b);
    }

    // ───────── 마스터(ADMIN·SUPER_MASTER — SecurityConfig가 /master/** 보호) ─────────

    @GetMapping("/master/guides")
    public List<Guide> masterGuides() { return guides.masterList(); }

    @PutMapping("/master/guides/{slug}")
    public Guide saveGuide(@PathVariable String slug, @RequestBody GuideInput b) { return guides.save(slug, b); }

    @DeleteMapping("/master/guides/{slug}")
    public ResponseEntity<Void> deleteGuide(@PathVariable String slug) {
        guides.delete(slug);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/master/ingredients")
    public List<IngredientInfo> masterIngredients(@RequestParam(required = false) String q) { return ingredients.search(q, 500); }

    /** 재료를 고치면 그 재료를 쓰는 레시피의 알레르기·식단·재료비·자동 영양도 다시 계산한다. */
    @PutMapping("/master/ingredients/{slug}")
    public IngredientInfo saveIngredient(@PathVariable String slug, @RequestBody IngredientInfo b) {
        if (b == null) throw com.sotdam.api.common.ApiException.invalid("재료 내용을 보내 주세요");
        if (b.slug() != null && !b.slug().equals(slug)) throw com.sotdam.api.common.ApiException.invalid("주소의 slug와 본문 slug가 달라요");
        IngredientInfo in = new IngredientInfo(slug, b.name(), b.aliases(), b.group(), b.allergens(), b.diets(), b.per100g(), b.pricePer100gKrw(),
                b.gramsPerUnit(), b.seasonMonths(), b.prep(), b.storage(), b.substitutes(), b.source());
        IngredientInfo saved = ingredients.save(in);
        derivation.recomputeAll();
        return saved;
    }
}
