package com.sotdam.api.kitchen;

import com.sotdam.api.ai.AiService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 주간 식단(/me/meal-plan) · 내 레시피(/me/recipes — 가져오기 포함) */
@RestController
@RequestMapping("/api/v1/me")
public class PlanAndMyRecipeController {
    private final MealPlanService plans;
    private final MyRecipeService mine;
    private final RecipeImporter importer;
    private final AiService ai;

    public PlanAndMyRecipeController(MealPlanService plans, MyRecipeService mine, RecipeImporter importer, AiService ai) {
        this.plans = plans;
        this.mine = mine;
        this.importer = importer;
        this.ai = ai;
    }

    // ───────── 식단 ─────────
    @GetMapping("/meal-plan")
    public MealPlanService.PlanView plan(@RequestParam(required = false) String week) { return plans.view(CurrentUser.id(), week); }

    public record EntryBody(String date, String slot, Long recipeId, Integer servings) {}

    @PostMapping("/meal-plan/entries")
    public MealPlanService.PlanView add(@RequestBody EntryBody b) { return plans.add(CurrentUser.id(), b.date(), b.slot(), b.recipeId(), b.servings()); }

    @DeleteMapping("/meal-plan/entries/{id}")
    public MealPlanService.PlanView remove(@PathVariable long id) { return plans.remove(CurrentUser.id(), id); }

    @PostMapping("/meal-plan/suggest")
    public MealPlanService.PlanView suggest(@RequestBody MealPlanService.SuggestRequest b) { return plans.suggest(CurrentUser.id(), b); }

    public record WeekBody(String weekStart) {}

    @PostMapping("/meal-plan/to-shopping")
    public ShoppingService.ListView toShopping(@RequestBody(required = false) WeekBody b) {
        return plans.toShopping(CurrentUser.id(), b == null ? null : b.weekStart());
    }

    // ───────── 내 레시피 ─────────
    @GetMapping("/recipes")
    public List<RecipeDtos.RecipeCard> myRecipes() { return mine.list(CurrentUser.id()); }

    public record ImportBody(String url, String text, String imageUploadId) {}

    /** 초안만 돌려준다(저장은 POST /me/recipes). 링크·글은 무제한, 사진은 AI 월 한도 */
    @PostMapping("/recipes/import")
    public RecipeImporter.ImportResult importRecipe(@RequestBody ImportBody b) {
        long uid = CurrentUser.id();
        int given = (b.url() == null || b.url().isBlank() ? 0 : 1) + (b.text() == null || b.text().isBlank() ? 0 : 1) + (b.imageUploadId() == null ? 0 : 1);
        if (given != 1) throw ApiException.invalid("링크·글·사진 중 하나만 보내 주세요");
        if (b.url() != null && !b.url().isBlank()) return importer.fromUrl(b.url());
        if (b.text() != null && !b.text().isBlank()) return importer.fromText(b.text());
        return ai.importImage(uid, b.imageUploadId());
    }

    @PostMapping("/recipes")
    public Map<String, Object> create(@RequestBody RecipeImporter.Draft d) { return mine.create(CurrentUser.id(), d); }

    @PutMapping("/recipes/{id}")
    public Map<String, Object> update(@PathVariable long id, @RequestBody RecipeImporter.Draft d) { return mine.update(CurrentUser.id(), id, d); }

    @DeleteMapping("/recipes/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        mine.delete(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }
}
