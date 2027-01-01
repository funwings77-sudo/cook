package com.sotdam.api.partner;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * 데이터 API 레시피(PRO 전용). 공개(PUBLISHED)이고 무료 열람(FREE)이며 크리에이터가 데이터 라이선스에 동의한 레시피만,
 * 항상 출처(크리에이터·솥담)와 원문 링크를 붙여 내보낸다. 내보낸 레시피 수는 크리에이터별로 세어 DATA_API 배분에 쓴다.
 */
@RestController
@RequestMapping("/partner/v1")
public class PartnerRecipeController {
    public record PartnerIngredient(String name, String household, Double grams) {}
    public record PartnerRecipe(long id, String slug, String title, String summary, String country, String category, String level, int minutes,
                                int servings, List<PartnerIngredient> ingredients, List<String> steps, Map<String, Object> creator,
                                String attribution, String link, String license) {}
    public record RecipePage(List<PartnerRecipe> items, int total, String attribution) {}

    private final RecipeRepository recipes;
    private final CreatorProfileRepository profiles;
    private final UserRepository users;
    private final ApiKeyService keys;
    private final String webBase;

    public PartnerRecipeController(RecipeRepository recipes, CreatorProfileRepository profiles, UserRepository users, ApiKeyService keys,
                                   @Value("${sotdam.web-base-url}") String webBase) {
        this.recipes = recipes;
        this.profiles = profiles;
        this.users = users;
        this.keys = keys;
        this.webBase = webBase.replaceAll("/$", "");
    }

    static ApiKeyService.Metered metered(HttpServletRequest req) {
        Object m = req.getAttribute(PartnerApiKeyFilter.ATTR);
        if (!(m instanceof ApiKeyService.Metered x)) throw ApiException.unauthorized();
        return x;
    }

    @GetMapping("/recipes")
    public RecipePage recipes(HttpServletRequest req, @RequestParam(required = false) String q, @RequestParam(defaultValue = "20") int size) {
        ApiKeyService.Metered m = metered(req);
        if (!"PRO".equals(m.plan())) throw new ApiException(HttpStatus.FORBIDDEN, "PLAN_REQUIRED", "레시피 데이터는 PRO 요금제에서만 쓸 수 있어요");
        Set<Long> optedIn = profiles.findByDataLicenseOptInTrue().stream().map(CreatorProfile::getUserId).collect(Collectors.toSet());
        String query = q == null ? "" : q.trim().toLowerCase();
        int limit = Math.max(1, Math.min(size, 50));
        List<Recipe> found = recipes.findByStatusAndTextLanguageIsNull("PUBLISHED").stream()
                .filter(r -> optedIn.contains(r.getCreatorId()) && "FREE".equals(r.getAccessType()))
                .filter(r -> query.isEmpty() || r.getTitle().toLowerCase().contains(query)
                        || (r.getIngredientNames() != null && r.getIngredientNames().toLowerCase().contains(query)))
                .limit(limit).toList();
        Map<Long, Long> served = new LinkedHashMap<>();
        List<PartnerRecipe> items = found.stream().map(r -> {
            served.merge(r.getCreatorId(), 1L, Long::sum);
            String name = users.findById(r.getCreatorId()).map(User::getDisplayName).orElse("크리에이터");
            String handle = profiles.findById(r.getCreatorId()).map(CreatorProfile::getHandle).orElse("");
            Map<String, Object> creator = new LinkedHashMap<>();
            creator.put("displayName", name);
            creator.put("handle", handle);
            return new PartnerRecipe(r.getId(), r.getSlug(), r.getTitle(), r.getSummary(), r.getCountry(), r.getCategory(), r.getDifficulty(),
                    r.getTotalMinutes(), r.getServings(),
                    r.getIngredients().stream().map(i -> new PartnerIngredient(i.name(), i.household(), i.grams())).toList(),
                    r.getSteps().stream().map(s -> s.text()).toList(), creator,
                    "레시피: " + name + " · 솥담(SOTDAM)", webBase + "/recipes/" + r.getSlug(),
                    "솥담 데이터 API 이용 조건에 따라 출처(크리에이터·솥담)와 링크를 함께 표시해야 해요");
        }).toList();
        keys.countServed(served);
        return new RecipePage(items, items.size(), PartnerApiKeyFilter.ATTRIBUTION);
    }
}
