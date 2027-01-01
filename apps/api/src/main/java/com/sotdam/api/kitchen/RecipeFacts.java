package com.sotdam.api.kitchen;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * 개인 주방 기능이 레시피를 쓰는 공통 규칙.
 *  - 쓸 수 있는 레시피: PUBLISHED(성인 레시피는 성인 확인 필요) 또는 내 PRIVATE 레시피
 *  - 파생 정보(course·1인분 재료비·식단·알레르기): 레시피 카드에 B1 재료 사전 값이 있으면 그것을, 없으면 FoodFacts 추정값
 */
@Component
public class RecipeFacts {
    public record Facts(String course, Long costPerServingKrw, List<String> diets, List<String> allergens) {}

    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;

    public RecipeFacts(RecipeRepository recipes, RecipeMapper mapper, UserRepository users) {
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
    }

    public static boolean visibleTo(Recipe r, User viewer) {
        if (r == null) return false;
        if ("PRIVATE".equals(r.getStatus())) return viewer != null && viewer.getId().equals(r.getCreatorId());
        if (!"PUBLISHED".equals(r.getStatus())) return false;
        return !r.isAdultOnly() || viewer != null && (viewer.isAdultVerified() || viewer.getId().equals(r.getCreatorId()));
    }

    /** 장보기·식단·박스에 넣을 수 있는 레시피(아니면 404, 성인 레시피는 403) */
    public Recipe usable(long recipeId, long userId) {
        Recipe r = recipes.findById(recipeId).orElseThrow(() -> ApiException.notFound("레시피"));
        User u = users.findById(userId).orElse(null);
        boolean own = r.getCreatorId() != null && r.getCreatorId() == userId;
        if ("PRIVATE".equals(r.getStatus()) ? !own : !"PUBLISHED".equals(r.getStatus()) && !own) throw ApiException.notFound("레시피");
        if (r.isAdultOnly() && !own && (u == null || !u.isAdultVerified())) throw ApiException.adultRequired();
        return r;
    }

    public RecipeDtos.RecipeCard card(Recipe r, List<String> pantry) { return mapper.card(r, pantry); }

    public Facts of(Recipe r) {
        if (r.isUntranslated()) return new Facts(r.getCourse(), null, List.of(), List.of()); // 외국어 재료로는 식단·알레르기를 짐작하지 않는다
        JsonNode card = Json.MAPPER.valueToTree(mapper.card(r, null));
        String course = text(card, "course");
        Long cost = card.path("costPerServingKrw").isNumber() ? card.path("costPerServingKrw").asLong() : null;
        List<String> diets = list(card, "diets");
        List<String> allergens = list(card, "allergens");
        if (course == null && cost == null) { diets = null; allergens = null; } // 재료 사전 계산 전 레시피 → 전부 추정값
        return new Facts(course != null ? course : FoodFacts.course(r), cost != null ? cost : FoodFacts.costPerServing(r),
                diets != null ? diets : FoodFacts.diets(r), allergens != null ? allergens : FoodFacts.allergens(r));
    }

    private static String text(JsonNode n, String field) {
        JsonNode v = n.path(field);
        return v.isMissingNode() || v.isNull() || v.asText().isBlank() ? null : v.asText();
    }

    private static List<String> list(JsonNode n, String field) {
        JsonNode v = n.path(field);
        if (!v.isArray()) return null;
        List<String> out = new ArrayList<>();
        v.forEach(x -> out.add(x.asText()));
        return out;
    }
}
