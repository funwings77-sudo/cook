package com.sotdam.api.recipe;

import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;

@Component
public class RecipeMapper {
    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final RecipeTitles titles;

    public RecipeMapper(UserRepository users, CreatorProfileRepository profiles, RecipeTitles titles) {
        this.users = users;
        this.profiles = profiles;
        this.titles = titles;
    }

    public RecipeDtos.CreatorSummary creator(long userId) {
        User u = users.findById(userId).orElse(null);
        CreatorProfile p = profiles.findById(userId).orElse(null);
        return new RecipeDtos.CreatorSummary(userId, u == null ? "알 수 없음" : u.getDisplayName(),
                p == null ? "user" + userId : p.getHandle(), null, p != null && p.isVerified(), p == null ? "INDIVIDUAL" : p.getKind());
    }

    public RecipeDtos.RecipeCard card(Recipe r, List<String> pantry) { return card(r, pantry, null); }

    /** people: 검색의 servings(인원) — 주면 그 인원 기준 재료비(costTotalKrw)를 함께 내려 준다 */
    public RecipeDtos.RecipeCard card(Recipe r, List<String> pantry, Integer people) {
        Integer total = people != null && people > 0 && r.getCostPerServingKrw() != null ? r.getCostPerServingKrw() * people : null;
        // 제목은 화면 언어로(번역이 저장돼 있을 때) — 레시피 화면은 api.recipes.text 로 본문 전체를 옮긴다
        return new RecipeDtos.RecipeCard(r.getId(), r.getSlug(), titles.title(r.getId(), r.getTitle()), r.getCountry(), r.getCategory(), r.getDifficulty(),
                r.getTotalMinutes(), r.getCoverUrl(), r.getAccessType(), r.getPriceKrw(), r.isVerified(), r.isAdultOnly(), r.rating(),
                creator(r.getCreatorId()), haveCount(r, pantry), r.getIngredients().size(), r.getStatus(),
                r.getCostPerServingKrw(), r.allergenList(), r.dietList(), r.getCourse(), total,
                r.getRegion(), RecipeDtos.SponsorLabel.of(r), r.flavorList(),
                RecipeDtos.RecipeSource.of(r), r.getOfficialKcal(), r.getCookingMethod(), r.themeList());
    }

    static RecipeDtos.PerServing perServing(Recipe r) {
        RecipeDtos.Nutrition n = r.getNutrition();
        int s = Math.max(1, r.getServings());
        if (n == null) return null;
        return new RecipeDtos.PerServing(Math.round((float) n.kcal() / s), Math.round(n.carbs() * 10 / s) / 10.0,
                Math.round(n.protein() * 10 / s) / 10.0, Math.round(n.fat() * 10 / s) / 10.0, Math.round((float) n.sodiumMg() / s));
    }

    public RecipeDtos.RecipeDetail detail(Recipe r, List<String> pantry, boolean locked) {
        List<RecipeDtos.Step> steps = locked ? r.getSteps().stream().limit(2).toList() : r.getSteps();
        return new RecipeDtos.RecipeDetail(r.getId(), r.getSlug(), r.getTitle(), r.getCountry(), r.getCategory(), r.getDifficulty(),
                r.getTotalMinutes(), r.getCoverUrl(), r.getAccessType(), r.getPriceKrw(), r.isVerified(), r.isAdultOnly(), r.rating(),
                creator(r.getCreatorId()), haveCount(r, pantry), r.getIngredients().size(), r.getStatus(),
                r.getSummary(), r.getServings(), r.getIngredients(), steps, locked,
                locked ? null : r.getAdvanced(), r.getNutrition(), r.getSources(), r.getCreatedAt().toString(), r.getRejectReason(),
                r.getCostPerServingKrw(), r.allergenList(), r.dietList(), r.getCourse(), r.isNutritionAuto(), perServing(r),
                r.getRegion(), RecipeDtos.SponsorLabel.of(r), r.flavorList(),
                RecipeDtos.RecipeSource.of(r), r.getOfficialKcal(), r.getCookingMethod(),
                // 원문은 번역 레시피에만, 잠긴 레시피에는 내리지 않는다
                locked || r.getOriginal() == null || "ko".equals(r.getOriginalLanguage()) ? null : r.getOriginal(),
                r.getTips() == null || r.getTips().isEmpty() || locked ? null : r.getTips(), r.isMinutesEstimated() ? Boolean.TRUE : null, r.themeList());
    }

    static Integer haveCount(Recipe r, List<String> pantry) {
        if (pantry == null || pantry.isEmpty()) return null;
        Set<String> have = new HashSet<>();
        pantry.forEach(p -> have.add(p.trim().toLowerCase()));
        return (int) r.getIngredients().stream().filter(i -> have.stream().anyMatch(h -> i.name().toLowerCase().contains(h))).count();
    }
}
