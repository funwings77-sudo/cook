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
                              com.sotdam.api.discovery.DiscoveryDtos.ProductNutrition nutrition, List<String> allergens, String ingredientsText) {}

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
        return new ProductView(p.getId(), p.getTitle(), p.getImageUrl(), p.getPriceKrw(), p.getCategory(), mapper.creator(p.getSellerId()), p.isAdultOnly(), p.getStock(),
                p.getNetGrams(), p.unitPricePer100gKrw(), p.getIngredientSlug(), p.getNutrition(), p.allergenList(), p.getIngredientsText());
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
