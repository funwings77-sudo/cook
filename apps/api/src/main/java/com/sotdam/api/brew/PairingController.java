package com.sotdam.api.brew;

import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * v4 B1 페어링. 점수 규칙(눈에 보이게):
 *  레시피 맛 태그 F, 음료가 잘 맞는 맛 D → 점수 = round(100 × |F ∩ D| ÷ |F|), 겹치는 맛이 하나도 없으면 빼고, 높은 순 6개(같으면 목록 순서).
 *  맛 태그가 없는 레시피는 '담백한 맛'으로 본다. 미성년·비로그인은 무알코올만, 술 상품(TRADITIONAL_LIQUOR)은 성인만.
 */
@RestController
@RequestMapping("/api/v1")
public class PairingController {
    public record DrinkView(String slug, String name, boolean alcoholic, String abvRange, String description, List<String> flavors, String guideSlug) {}
    /** flavors: reason 문장에 든 맛 code(다른 언어 화면이 직접 문장을 만들 때) */
    public record PairingView(DrinkView drink, String reason, int score, List<String> flavors) {}
    public record RecipePairings(List<String> flavors, List<PairingView> drinks, List<CommerceController.ProductView> products) {}
    public record DrinkPairings(DrinkView drink, List<RecipeDtos.RecipeCard> recipes) {}

    private final Drink.Repo drinks;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final CommerceRepos.Products products;
    private final CommerceController commerce;
    private final Viewers viewers;

    public PairingController(Drink.Repo drinks, RecipeRepository recipes, RecipeMapper mapper, CommerceRepos.Products products,
                             CommerceController commerce, Viewers viewers) {
        this.drinks = drinks;
        this.recipes = recipes;
        this.mapper = mapper;
        this.products = products;
        this.commerce = commerce;
        this.viewers = viewers;
    }

    static DrinkView view(Drink d) {
        return new DrinkView(d.getSlug(), d.getName(), d.isAlcoholic(), d.getAbvRange(), d.getDescription(), d.flavorList(), d.getGuideSlug());
    }

    @GetMapping("/drinks")
    @Transactional(readOnly = true)
    public List<DrinkView> list() {
        boolean adult = viewers.adult(CurrentUser.idOptional().orElse(null));
        return drinks.findAllByOrderBySortOrderAsc().stream().filter(d -> adult || !d.isAlcoholic()).map(PairingController::view).toList();
    }

    @GetMapping("/drinks/{slug}/pairings")
    @Transactional(readOnly = true)
    public DrinkPairings drinkPairings(@PathVariable String slug) {
        Drink d = drinks.findById(slug).orElseThrow(() -> ApiException.notFound("음료"));
        boolean adult = viewers.adult(CurrentUser.idOptional().orElse(null));
        if (d.isAlcoholic() && !adult) throw ApiException.adultRequired();
        Set<String> want = new HashSet<>(d.flavorList());
        record Scored(Recipe r, long overlap) {}
        List<RecipeDtos.RecipeCard> cards = recipes.findByStatusAndTextLanguageIsNull("PUBLISHED").stream()
                .filter(r -> adult || !r.isAdultOnly())
                .map(r -> new Scored(r, flavorsOf(r).stream().filter(want::contains).count()))
                .filter(s -> s.overlap() > 0)
                .sorted(Comparator.comparingLong(Scored::overlap).reversed().thenComparing(s -> -s.r().rating()).thenComparing(s -> s.r().getId()))
                .limit(12).map(s -> mapper.card(s.r(), null)).toList();
        return new DrinkPairings(view(d), cards);
    }

    @GetMapping("/recipes/{id}/pairings")
    @Transactional(readOnly = true)
    public RecipePairings recipePairings(@PathVariable long id) {
        Long viewer = CurrentUser.idOptional().orElse(null);
        Recipe r = recipes.findById(id).orElseThrow(() -> ApiException.notFound("레시피"));
        boolean owner = viewer != null && viewer.equals(r.getCreatorId());
        if (!"PUBLISHED".equals(r.getStatus()) && !owner) throw ApiException.notFound("레시피");
        boolean adult = viewers.adult(viewer);
        if (r.isAdultOnly() && !owner && !adult) throw ApiException.adultRequired();

        List<String> flavors = flavorsOf(r);
        List<String> basis = flavors.isEmpty() ? List.of("LIGHT") : flavors;
        List<PairingView> scored = new ArrayList<>();
        for (Drink d : drinks.findAllByOrderBySortOrderAsc()) {
            if (d.isAlcoholic() && !adult) continue;
            List<String> matched = basis.stream().filter(d.flavorList()::contains).toList();
            if (matched.isEmpty()) continue;
            int score = (int) Math.round(100.0 * matched.size() / basis.size());
            String labels = String.join("·", matched.stream().map(Flavors::label).toList());
            scored.add(new PairingView(view(d), "이 요리의 " + labels + "에 잘 어울려요", score, matched));
        }
        // 안정 정렬: 점수가 같으면 음료 목록 순서
        scored.sort(Comparator.comparingInt(PairingView::score).reversed());
        List<PairingView> top = scored.stream().limit(6).toList();

        Set<String> drinkSlugs = new HashSet<>();
        top.forEach(p -> drinkSlugs.add(p.drink().slug()));
        List<CommerceController.ProductView> prods = products.findByActiveTrueOrderByIdDesc().stream()
                .filter(p -> p.getStock() > 0 && listed(p))
                .filter(p -> adult
                        ? "TRADITIONAL_LIQUOR".equals(p.getCategory()) || drinkSlugs.contains(p.getIngredientSlug())
                        : !p.isAdultOnly() && !"TRADITIONAL_LIQUOR".equals(p.getCategory()) && drinkSlugs.contains(p.getIngredientSlug()))
                .limit(6).map(commerce::view).toList();
        return new RecipePairings(flavors, top, prods);
    }

    /** 입점 심사 중·반려 상품은 빼기 */
    private static boolean listed(Product p) {
        String s = p.getReviewStatus();
        return s == null || "APPROVED".equals(s);
    }

    private static List<String> flavorsOf(Recipe r) { return r.flavorList(); }
}
