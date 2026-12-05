package com.sotdam.api.commerce;

import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.UserRepository;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class CommerceController {
    public record ProductView(long id, String title, String imageUrl, long priceKrw, String category, RecipeDtos.CreatorSummary seller,
                              boolean adultOnly, int stock,
                              // v3(B1) 상품 정보 도구
                              Integer netGrams, Long unitPricePer100gKrw, String ingredientSlug,
                              com.sotdam.api.discovery.DiscoveryDtos.ProductNutrition nutrition, List<String> allergens, String ingredientsText,
                              // v4(S1) 바코드 · 입점 심사 · 리뷰 · 주방용품 도구
                              String barcode, String reviewStatus, Double rating, Integer reviewCount, List<String> tools) {
        public static ProductView of(Product p, RecipeDtos.CreatorSummary seller) {
            return new ProductView(p.getId(), p.getTitle(), p.getImageUrl(), p.getPriceKrw(), p.getCategory(), seller, p.isAdultOnly(), p.getStock(),
                    p.getNetGrams(), p.unitPricePer100gKrw(), p.getIngredientSlug(), p.getNutrition(), p.allergenList(), p.getIngredientsText(),
                    p.getBarcode(), p.getReviewStatus(), p.rating(), p.getReviewCount(), p.toolList().isEmpty() ? null : p.toolList());
        }
    }

    private final CommerceRepos.Products products;
    private final CommerceService service;
    private final RecipeMapper mapper;
    private final UserRepository users;

    public CommerceController(CommerceRepos.Products products, CommerceService service, RecipeMapper mapper, UserRepository users) {
        this.products = products;
        this.service = service;
        this.mapper = mapper;
        this.users = users;
    }

    public ProductView view(Product p) {
        return ProductView.of(p, mapper.creator(p.getSellerId()));
    }

    @GetMapping("/products")
    @Transactional(readOnly = true)
    public List<ProductView> list(@RequestParam(required = false) Long recipeId) {
        boolean adult = CurrentUser.idOptional().flatMap(users::findById).map(u -> u.isAdultVerified()).orElse(false);
        List<Product> list = recipeId == null ? products.findByActiveTrueOrderByIdDesc() : products.forRecipe(String.valueOf(recipeId));
        return list.stream().filter(p -> adult || !p.isAdultOnly()).map(this::view).toList();
    }

    public record OrderBody(List<CommerceService.Item> items, Long attributionRecipeId, String channel) {}

    @PostMapping("/orders")
    public CommerceService.Result order(@RequestBody OrderBody b) {
        return service.order(CurrentUser.id(), b.items(), b.attributionRecipeId());
    }
}
