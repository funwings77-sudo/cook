package com.sotdam.api.market;

import com.sotdam.api.b2b.B2b;
import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * A6 레시피 도구·향토 지역 · A7 바코드 · A4 입점 심사 · A8 브랜드 분석.
 * 바코드는 마켓 상품 안에서만 찾는다(외부 바코드 DB 없음).
 */
@RestController
@RequestMapping("/api/v1")
public class MarketController {
    private static final Pattern BARCODE = Pattern.compile("\\d{8,14}");

    public interface ProductQueries extends JpaRepository<Product, Long> {
        Optional<Product> findFirstByBarcodeAndActiveTrue(String barcode);
        boolean existsByBarcodeAndIdNot(String barcode, Long id);
        List<Product> findByReviewStatusOrderByIdAsc(String reviewStatus);
        List<Product> findByActiveTrueAndCategoryIn(List<String> categories);
    }

    public record ToolsView(List<String> tools, List<CommerceController.ProductView> products) {}
    public record RegionCount(String country, String region, long count) {}
    public record BarcodeLookup(CommerceController.ProductView product, String ingredientSlug) {}

    private final ProductQueries productQueries;
    private final CommerceRepos.Products products;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final B2b.Guard guard;
    private final NotificationService notifications;
    private final BrandInsightService insights;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.sotdam.api.discovery.IngredientService ingredients;
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.recipe.RecipeIndex index;

    public MarketController(ProductQueries productQueries, CommerceRepos.Products products, RecipeRepository recipes, RecipeMapper mapper, UserRepository users,
                            B2b.Guard guard, NotificationService notifications, BrandInsightService insights) {
        this.productQueries = productQueries;
        this.products = products;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
        this.guard = guard;
        this.notifications = notifications;
        this.insights = insights;
    }

    private CommerceController.ProductView view(Product p) { return CommerceController.ProductView.of(p, mapper.creator(p.getSellerId())); }

    private boolean adult() { return CurrentUser.idOptional().flatMap(users::findById).map(User::isAdultVerified).orElse(false); }

    // ───────── A6 도구 · 지역 ─────────

    @GetMapping("/recipes/{id}/tools")
    @Transactional(readOnly = true)
    public ToolsView tools(@PathVariable long id) {
        Long uid = CurrentUser.idOptional().orElse(null);
        Recipe r = recipes.findById(id).filter(x -> "PUBLISHED".equals(x.getStatus()) || (uid != null && uid.equals(x.getCreatorId())))
                .orElseThrow(() -> ApiException.notFound("레시피"));
        if (r.isAdultOnly() && !adult() && !r.getCreatorId().equals(uid)) throw ApiException.adultRequired();
        List<String> tools = r.toolList();
        List<String> keys = tools.stream().map(t -> t.toLowerCase(Locale.ROOT).replace(" ", "")).toList();
        List<CommerceController.ProductView> matched = keys.isEmpty() ? List.of() : productQueries.findByActiveTrueAndCategoryIn(List.of("KITCHENWARE", "APPLIANCE")).stream()
                .filter(p -> p.toolList().stream().map(t -> t.toLowerCase(Locale.ROOT).replace(" ", ""))
                        .anyMatch(t -> keys.stream().anyMatch(k -> k.contains(t) || t.contains(k))))
                .limit(12).map(this::view).toList();
        return new ToolsView(tools, matched);
    }

    @GetMapping("/recipes/regions")
    @Transactional(readOnly = true)
    public List<RegionCount> regions(@RequestParam(required = false) String country) {
        var only = com.sotdam.api.recipe.RecipeService.countries(country); // 쉼표로 여러 나라
        boolean adult = adult();
        Map<String, long[]> counts = new LinkedHashMap<>();
        Map<String, String[]> keys = new LinkedHashMap<>();
        for (var r : index.published()) {
            if (r.region() == null || r.region().isBlank() || (!adult && r.adultOnly())) continue;
            if (!only.isEmpty() && !only.contains(r.country())) continue;
            String k = r.country() + "|" + r.region();
            counts.computeIfAbsent(k, x -> new long[1])[0]++;
            keys.putIfAbsent(k, new String[]{r.country(), r.region()});
        }
        List<RegionCount> out = new ArrayList<>();
        counts.forEach((k, v) -> out.add(new RegionCount(keys.get(k)[0], keys.get(k)[1], v[0])));
        out.sort(Comparator.comparingLong(RegionCount::count).reversed().thenComparing(RegionCount::country).thenComparing(RegionCount::region));
        return out;
    }

    public record CountryCount(String country, long count) {}

    /** 나라별 레시피 수 — 찾기 화면 '나라로' 칩 */
    @GetMapping("/recipes/countries")
    @Transactional(readOnly = true)
    public List<CountryCount> countries() {
        boolean adult = adult();
        Map<String, long[]> counts = new LinkedHashMap<>();
        for (var r : index.published()) {
            if (r.country().isBlank() || (!adult && r.adultOnly())) continue;
            counts.computeIfAbsent(r.country().toUpperCase(Locale.ROOT), x -> new long[1])[0]++;
        }
        List<CountryCount> out = new ArrayList<>();
        counts.forEach((k, v) -> out.add(new CountryCount(k, v[0])));
        out.sort(Comparator.comparingLong(CountryCount::count).reversed().thenComparing(CountryCount::country));
        return out;
    }

    public record ThemeCount(String theme, long count) {}

    /** 테마별 레시피 수(나라를 주면 그 나라 안에서) — 찾기 화면 테마 칩 */
    @GetMapping("/recipes/themes")
    @Transactional(readOnly = true)
    public List<ThemeCount> themes(@RequestParam(required = false) String country) {
        var only = com.sotdam.api.recipe.RecipeService.countries(country); // 쉼표로 여러 나라
        boolean adult = adult();
        Map<String, long[]> counts = new LinkedHashMap<>();
        for (String c : com.sotdam.api.recipe.RecipeThemes.CODES) counts.put(c, new long[1]);
        for (var r : index.published()) {
            if (!adult && r.adultOnly()) continue;
            if (!only.isEmpty() && !only.contains(r.country())) continue;
            for (String t : r.themeList()) { long[] c = counts.get(t); if (c != null) c[0]++; }
        }
        List<ThemeCount> out = new ArrayList<>();
        counts.forEach((k, v) -> { if (v[0] > 0) out.add(new ThemeCount(k, v[0])); });
        return out;
    }

    public record RegionBody(String region) {}

    @PutMapping("/studio/recipes/{recipeId}/region")
    @Transactional
    public ResponseEntity<Void> setRegion(@PathVariable long recipeId, @RequestBody RegionBody b) {
        Recipe r = recipes.findById(recipeId).filter(x -> x.getCreatorId() == CurrentUser.id()).orElseThrow(() -> ApiException.notFound("내 레시피"));
        r.setRegion(V4.optText(b == null ? null : b.region(), "지역", 40));
        return ResponseEntity.noContent().build();
    }

    // ───────── 상품 1개(공개, 입점 심사 통과·판매 중만) ─────────

    @GetMapping("/products/{id:[0-9]+}")
    @Transactional(readOnly = true)
    public CommerceController.ProductView product(@PathVariable long id) {
        Product p = products.findById(id).filter(Product::isActive).filter(x -> "APPROVED".equals(x.getReviewStatus())).orElseThrow(() -> ApiException.notFound("상품"));
        if (p.isAdultOnly() && !adult()) throw ApiException.adultRequired();
        return view(p);
    }

    // ───────── A7 바코드 ─────────

    static String checkBarcode(String code) {
        String c = code == null ? "" : code.trim();
        if (!BARCODE.matcher(c).matches()) throw ApiException.invalid("바코드는 숫자 8~14자리예요");
        return c;
    }

    @GetMapping("/products/barcode/{code}")
    @Transactional(readOnly = true)
    public BarcodeLookup byBarcode(@PathVariable String code) {
        boolean adult = adult();
        Product p = productQueries.findFirstByBarcodeAndActiveTrue(checkBarcode(code)).filter(x -> adult || !x.isAdultOnly()).orElse(null);
        return new BarcodeLookup(p == null ? null : view(p), p == null ? null : p.getIngredientSlug());
    }

    public record BarcodeBody(String code) {}

    /** 바코드로 찾은 상품의 재료를 냉장고 재료(이름)에 추가 → 바뀐 냉장고 목록 */
    @PostMapping("/me/pantry/barcode")
    @Transactional
    public List<String> pantryByBarcode(@RequestBody BarcodeBody b) {
        User u = users.findById(CurrentUser.id()).orElseThrow(ApiException::unauthorized);
        Product p = productQueries.findFirstByBarcodeAndActiveTrue(checkBarcode(b == null ? null : b.code())).orElseThrow(() -> ApiException.notFound("이 바코드의 마켓 상품"));
        if (p.getIngredientSlug() == null) throw ApiException.invalid("이 상품에는 재료 정보가 없어서 냉장고에 넣을 수 없어요");
        String name = ingredients == null ? p.getIngredientSlug()
                : ingredients.find(p.getIngredientSlug()).map(com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo::name).orElse(p.getIngredientSlug());
        List<String> pantry = new ArrayList<>(u.getPantry());
        if (pantry.stream().noneMatch(x -> x.equalsIgnoreCase(name)) && pantry.size() < 100) pantry.add(name);
        u.setPantry(pantry);
        return u.getPantry();
    }

    public record ExtrasBody(String barcode, List<String> tools) {}

    @PutMapping("/studio/products/{id}/extras")
    @Transactional
    public CommerceController.ProductView extras(@PathVariable long id, @RequestBody ExtrasBody b) {
        long uid = CurrentUser.id();
        guard.requireBusiness(uid);
        Product p = products.findById(id).filter(x -> x.getSellerId() == uid).orElseThrow(() -> ApiException.notFound("내 상품"));
        if (b == null) throw ApiException.invalid("바꿀 내용을 넣어 주세요");
        if (b.barcode() != null) {
            if (b.barcode().isBlank()) p.setBarcode(null);
            else {
                String code = checkBarcode(b.barcode());
                if (productQueries.existsByBarcodeAndIdNot(code, id)) throw ApiException.conflict("다른 상품에 등록된 바코드예요");
                p.setBarcode(code);
            }
        }
        if (b.tools() != null) {
            List<String> t = b.tools().stream().filter(x -> x != null && !x.isBlank()).map(String::trim).distinct().toList();
            if (t.size() > 10 || t.stream().anyMatch(x -> x.length() > 30 || x.contains("|"))) throw ApiException.invalid("도구는 10개, 한 개 30자까지예요");
            p.setTools(t.isEmpty() ? "" : "|" + String.join("|", t) + "|");
        }
        return view(p);
    }

    // ───────── A8 브랜드 분석 ─────────

    @GetMapping("/studio/brand-insights")
    public BrandInsightService.Insight brandInsights(@RequestParam(required = false) Integer year) {
        long uid = CurrentUser.id();
        guard.requireBusiness(uid);
        return insights.insight(uid, year);
    }

    @GetMapping("/master/brands")
    public List<BrandInsightService.Insight> brands(@RequestParam(required = false) Integer year) { return insights.all(year); }

    // ───────── A4 입점 심사(마스터) ─────────

    @GetMapping("/master/products/pending")
    @Transactional(readOnly = true)
    public List<CommerceController.ProductView> pending() {
        return productQueries.findByReviewStatusOrderByIdAsc("PENDING_REVIEW").stream().map(this::view).toList();
    }

    public record ReviewBody(Boolean approve, String note) {}

    @PostMapping("/master/products/{id}/review")
    @Transactional
    public CommerceController.ProductView review(@PathVariable long id, @RequestBody ReviewBody b) {
        Product p = products.findById(id).orElseThrow(() -> ApiException.notFound("상품"));
        if (!"PENDING_REVIEW".equals(p.getReviewStatus())) throw ApiException.conflict("입점 심사 대기 상품이 아니에요");
        boolean ok = b != null && Boolean.TRUE.equals(b.approve());
        String note = V4.optText(b == null ? null : b.note(), "메모", 500);
        if (!ok && note == null) throw ApiException.invalid("반려 사유를 적어 주세요");
        p.setReviewStatus(ok ? "APPROVED" : "REJECTED");
        p.setReviewNote(note);
        p.setActive(ok);
        notifications.notify(p.getSellerId(), "PRODUCT_REVIEWED", ok ? "상품이 입점 심사를 통과했어요" : "상품 입점 심사 결과를 확인해 주세요", null,
                ok ? "'{title}' · 이제 마켓에 보여요" : "'{title}' · {note}", NotificationService.p("title", p.getTitle(), "note", note), "/studio/products");
        return view(p);
    }
}
