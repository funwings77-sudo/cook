package com.sotdam.api.foodproduct;

import tools.jackson.core.type.TypeReference;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;

/** 가공식품(시판 제품) 조회 — 출처 Open Food Facts(ODbL 1.0). 모든 응답에 출처·라이선스를 붙인다. */
@RestController
@RequestMapping("/api/v1")
public class FoodProductController {
    public static final String ATTRIBUTION = "제품 정보: Open Food Facts 기여자(openfoodfacts.org), ODbL 1.0";
    public static final String LICENSE = "Open Database License(ODbL) 1.0";
    public static final String SOURCE_URL = "https://world.openfoodfacts.org/";

    public record View(String barcode, String name, String nameEn, String brand, String quantity, Double netGrams, List<String> categories,
                       String ingredientsText, List<String> allergens, List<String> traces, List<String> allergenTags, Map<String, Double> per100g,
                       String nutriscore, Integer nova, String ingredientSlug, String sourceUrl, String sourceModified) {}

    public record Page(List<View> items, long total, String attribution, String license, String sourceUrl) {}

    private final FoodProduct.Repo repo;

    public FoodProductController(FoodProduct.Repo repo) { this.repo = repo; }

    /** 이름·브랜드·바코드로 찾기 */
    @GetMapping("/food-products")
    public Page search(@RequestParam(required = false) String q, @RequestParam(defaultValue = "20") int size) {
        int n = Math.min(Math.max(size, 1), 100);
        if (q == null || q.isBlank()) return page(repo.findAll(PageRequest.of(0, n)).getContent(), repo.count());
        String k = q.trim();
        List<FoodProduct> list = repo.search("%" + k.toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%", k.replaceAll("\\D", ""), PageRequest.of(0, n));
        return page(list, list.size());
    }

    @GetMapping("/food-products/{barcode}")
    public View one(@PathVariable String barcode) {
        return repo.findById(barcode.replaceAll("\\D", "")).map(FoodProductController::view).orElseThrow(() -> ApiException.notFound("제품"));
    }

    /** 재료 사전 한 항목에 연결된 시판 제품 */
    @GetMapping("/ingredients/{slug}/packaged")
    public Page byIngredient(@PathVariable String slug, @RequestParam(defaultValue = "12") int size) {
        int n = Math.min(Math.max(size, 1), 60);
        return page(repo.findByIngredientSlugOrderByNameAsc(slug, PageRequest.of(0, n)), repo.countByIngredientSlug(slug));
    }

    private static Page page(List<FoodProduct> list, long total) {
        return new Page(list.stream().map(FoodProductController::view).toList(), total, ATTRIBUTION, LICENSE, SOURCE_URL);
    }

    static View view(FoodProduct p) {
        Map<String, Double> per100 = p.getPer100gJson() == null ? null : Json.read(p.getPer100gJson(), new TypeReference<Map<String, Double>>() {});
        return new View(p.getBarcode(), p.getName(), p.getNameEn(), p.getBrand(), p.getQuantity(), p.getNetGrams(), split(p.getCategories()),
                p.getIngredientsText(), split(p.getAllergens()), split(p.getTraces()), split(p.getAllergenTags()), per100, p.getNutriscore(), p.getNova(),
                p.getIngredientSlug(), "https://world.openfoodfacts.org/product/" + p.getBarcode(), p.getSourceModified());
    }

    static List<String> split(String s) {
        return s == null || s.isBlank() ? List.of() : Arrays.stream(s.split("\\|")).filter(x -> !x.isBlank()).toList();
    }
}
