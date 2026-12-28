package com.sotdam.api.recipe;

import com.sotdam.api.security.CurrentUser;
import java.util.Arrays;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class RecipeController {
    private final RecipeService service;
    private final EngagementService engagement;
    private final SavedRecipe.Repo saved;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final RecipeTextService textService;

    public RecipeController(RecipeService service, EngagementService engagement, SavedRecipe.Repo saved, RecipeRepository recipes, RecipeMapper mapper,
                            RecipeTextService textService) {
        this.service = service;
        this.engagement = engagement;
        this.saved = saved;
        this.recipes = recipes;
        this.mapper = mapper;
        this.textService = textService;
    }

    @GetMapping("/recipes")
    public RecipeService.PageResult<RecipeDtos.RecipeCard> list(
            @RequestParam(required = false) String q, @RequestParam(required = false) String category,
            @RequestParam(required = false) String country, @RequestParam(required = false) String level,
            @RequestParam(required = false) Integer maxMinutes, @RequestParam(required = false) String have,
            @RequestParam(required = false) String sort, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            // v3(B1): 제외 재료·식단·알레르기 없음·1인분 재료비 상한·식단 역할·인원(쉼표 목록)
            @RequestParam(required = false) String exclude, @RequestParam(required = false) String diets,
            @RequestParam(required = false) String allergenFree, @RequestParam(required = false) Integer maxCostKrw,
            @RequestParam(required = false) String course, @RequestParam(required = false) Integer servings,
            // v4(S1): 향토 지역 · 협찬 레시피 포함 여부
            @RequestParam(required = false) String region, @RequestParam(required = false) Boolean sponsored,
            // v6: 조리법 · 1인분 열량 상한 · 출처(PUBLIC|CREATOR)
            @RequestParam(required = false) String cookingMethod, @RequestParam(required = false) Integer maxKcal,
            @RequestParam(required = false) String source, @RequestParam(required = false) String theme,
            // 단계 사진이 있는 레시피만
            @RequestParam(required = false) Boolean stepPhotos) {
        List<String> haveList = have == null || have.isBlank() ? null : Arrays.stream(have.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        var filters = new RecipeService.Filters(csv(exclude), csv(diets), csv(allergenFree), maxCostKrw, course, servings, region, sponsored,
                cookingMethod, maxKcal, source, theme, stepPhotos);
        return service.search(new RecipeService.Query(q, category, country, level, maxMinutes, haveList, sort, page, size), filters, CurrentUser.idOptional().orElse(null));
    }

    private static List<String> csv(String s) {
        return s == null || s.isBlank() ? null : Arrays.stream(s.split(",")).map(String::trim).filter(x -> !x.isEmpty()).toList();
    }

    @GetMapping("/recipes/{idOrSlug}")
    public RecipeDtos.RecipeDetail detail(@PathVariable String idOrSlug) {
        return service.detail(idOrSlug, CurrentUser.idOptional().orElse(null));
    }

    /** 요리 모드: 단계·준비물을 고른 언어로(한국어는 본문 그대로, 다른 언어는 AI 번역 — 한 번 만들면 저장본) */
    @GetMapping("/recipes/{idOrSlug}/text")
    public RecipeTextService.Text text(@PathVariable String idOrSlug, @RequestParam String lang) {
        return textService.text(idOrSlug, lang, CurrentUser.idOptional().orElse(null));
    }

    @GetMapping("/recipes/{idOrSlug}/similar")
    @Transactional(readOnly = true)
    public List<RecipeDtos.RecipeCard> similar(@PathVariable String idOrSlug, @RequestParam(defaultValue = "3") int size) {
        return service.similarTo(idOrSlug, size, CurrentUser.idOptional().orElse(null));
    }

    @GetMapping("/recipes/suggest")
    @Transactional(readOnly = true)
    public List<RecipeDtos.RecipeCard> suggest(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "3") int size) {
        return service.suggest(q, size, CurrentUser.idOptional().orElse(null));
    }

    public record EventBody(String type, Long dwellMs, Integer rating, Integer step) {}

    @PostMapping("/recipes/{id}/events")
    public ResponseEntity<Void> event(@PathVariable long id, @RequestBody EventBody b) {
        engagement.record(CurrentUser.id(), id, b.type(), b.dwellMs(), b.rating(), b.step());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/recipes/{id}/save")
    @Transactional
    public ResponseEntity<Void> save(@PathVariable long id) {
        long uid = CurrentUser.id();
        if (!saved.existsByUserIdAndRecipeId(uid, id)) {
            SavedRecipe s = new SavedRecipe();
            s.setUserId(uid); s.setRecipeId(id);
            saved.save(s);
            engagement.record(uid, id, "SAVE", null, null, null);
        }
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/recipes/{id}/save")
    @Transactional
    public ResponseEntity<Void> unsave(@PathVariable long id) {
        saved.deleteByUserIdAndRecipeId(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me/saves")
    @Transactional(readOnly = true)
    public List<RecipeDtos.RecipeCard> saves() {
        long uid = CurrentUser.id();
        // 공개 레시피 + 나만 보는 내 레시피
        return saved.findByUserIdOrderByCreatedAtDesc(uid).stream()
                .map(s -> recipes.findById(s.getRecipeId()).orElse(null))
                .filter(r -> r != null && ("PUBLISHED".equals(r.getStatus()) || Long.valueOf(uid).equals(r.getCreatorId())))
                .map(r -> mapper.card(r, null)).toList();
    }
}
