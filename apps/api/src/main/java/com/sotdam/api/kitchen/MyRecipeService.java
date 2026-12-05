package com.sotdam.api.kitchen;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.discovery.RecipeDerivation;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.UserRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 내 레시피(가져온·직접 적은 개인 레시피) = recipes.status 'PRIVATE', creatorId = 나.
 * 공개 목록·검색·비슷한 레시피·랭킹·홈·스튜디오·검수에는 나오지 않고(모두 PUBLISHED만 조회), 상세는 본인만(남에게는 404).
 * 장보기·식단·요리 모드에서는 본인이 쓸 수 있다. 사진은 저장하지 않고(coverUrl 없음), 원문 링크는 sources[0]에 남긴다.
 */
@Service
public class MyRecipeService {
    private static final Logger log = LoggerFactory.getLogger(MyRecipeService.class);
    public static final int MAX_PRIVATE = 1000;
    private static final List<String> CATEGORIES = List.of("COOKING", "BAKING", "FERMENTATION");

    public interface Privates extends JpaRepository<Recipe, Long> {
        List<Recipe> findByCreatorIdAndStatusOrderByUpdatedAtDesc(Long creatorId, String status);
        long countByCreatorIdAndStatus(Long creatorId, String status);
    }

    private final Privates privates;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final RecipeDerivation derivation;
    private final Collections.Entries entries;
    private final Collections.Notes notes;
    private final MealEntry.Repo meals;

    public MyRecipeService(Privates privates, RecipeRepository recipes, RecipeMapper mapper, UserRepository users, RecipeDerivation derivation,
                           Collections.Entries entries, Collections.Notes notes, MealEntry.Repo meals) {
        this.privates = privates;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
        this.derivation = derivation;
        this.entries = entries;
        this.notes = notes;
        this.meals = meals;
    }

    @Transactional(readOnly = true)
    public List<RecipeDtos.RecipeCard> list(long uid) {
        List<String> pantry = users.findById(uid).map(u -> u.getPantry()).orElse(List.of());
        return privates.findByCreatorIdAndStatusOrderByUpdatedAtDesc(uid, "PRIVATE").stream().map(r -> mapper.card(r, pantry)).toList();
    }

    private Recipe mine(long uid, long id) {
        return recipes.findById(id).filter(r -> "PRIVATE".equals(r.getStatus()) && r.getCreatorId() == uid)
                .orElseThrow(() -> ApiException.notFound("내 레시피"));
    }

    /** RecipeDetail + ownerOnly·sourceUrl(계약 v3 필드) */
    public Map<String, Object> detail(Recipe r) {
        List<String> pantry = users.findById(r.getCreatorId()).map(u -> u.getPantry()).orElse(List.of());
        @SuppressWarnings("unchecked")
        Map<String, Object> out = Json.MAPPER.convertValue(mapper.detail(r, pantry, false), LinkedHashMap.class);
        out.put("ownerOnly", true);
        String src = sourceUrl(r);
        if (src != null) out.put("sourceUrl", src);
        out.values().removeIf(v -> v == null);
        return out;
    }

    public static String sourceUrl(Recipe r) {
        return r.getSources() == null ? null : r.getSources().stream().filter(s -> s != null && s.matches("^https?://.*")).findFirst().orElse(null);
    }

    @Transactional
    public Map<String, Object> create(long uid, RecipeImporter.Draft d) {
        if (privates.countByCreatorIdAndStatus(uid, "PRIVATE") >= MAX_PRIVATE) throw ApiException.invalid("내 레시피는 " + MAX_PRIVATE + "개까지 저장할 수 있어요");
        Recipe r = new Recipe();
        r.setCreatorId(uid);
        r.setStatus("PRIVATE");
        r.setSlug("my-" + uid + "-" + Long.toString(System.nanoTime(), 36));
        r.setAccessType("FREE");
        apply(r, d);
        r = recipes.save(r);
        derive(r);
        return detail(r);
    }

    @Transactional
    public Map<String, Object> update(long uid, long id, RecipeImporter.Draft d) {
        Recipe r = mine(uid, id);
        apply(r, d);
        derive(r);
        return detail(r);
    }

    @Transactional
    public void delete(long uid, long id) {
        Recipe r = mine(uid, id);
        entries.deleteByRecipeId(r.getId());
        notes.deleteByRecipeId(r.getId());
        meals.deleteByRecipeId(r.getId());
        recipes.delete(r);
    }

    private void derive(Recipe r) {
        try { derivation.derive(r); } catch (RuntimeException e) { log.warn("내 레시피 재료 계산 건너뜀: {}", e.getClass().getSimpleName()); }
    }

    static RecipeDtos.Ingredient ingredient(String name, String household, Double grams, String note) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name); m.put("household", household == null || household.isBlank() ? "적당량" : household);
        m.put("grams", grams); m.put("note", note);
        return Json.MAPPER.convertValue(m, RecipeDtos.Ingredient.class);
    }

    static RecipeDtos.Step step(int order, String text, Integer timerSeconds) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("order", order); m.put("text", text); m.put("needs", List.of()); m.put("timerSeconds", timerSeconds); m.put("safety", List.of());
        return Json.MAPPER.convertValue(m, RecipeDtos.Step.class);
    }

    private static void apply(Recipe r, RecipeImporter.Draft d) {
        if (d == null) throw ApiException.invalid("레시피 내용이 필요해요");
        String title = d.title() == null ? "" : d.title().trim();
        if (title.isEmpty() || title.length() > 160) throw ApiException.invalid("레시피 이름은 1~160자예요");
        r.setTitle(title);
        r.setSummary(d.summary() == null ? null : d.summary().length() > 1000 ? d.summary().substring(0, 1000) : d.summary());
        int servings = d.servings() == null ? 2 : d.servings();
        if (servings < 1 || servings > 50) throw ApiException.invalid("인분은 1~50이에요");
        r.setServings(servings);
        int minutes = d.minutes() == null ? 0 : d.minutes();
        if (minutes < 0 || minutes > 10_000) throw ApiException.invalid("조리 시간이 올바르지 않아요");
        r.setTotalMinutes(minutes);
        String cat = d.category() == null ? "COOKING" : d.category();
        if (!CATEGORIES.contains(cat)) throw ApiException.invalid("분류는 COOKING·BAKING·FERMENTATION 중 하나예요");
        r.setCategory(cat);
        String country = d.country() == null || d.country().isBlank() ? "KR" : d.country().trim().toUpperCase();
        if (!country.matches("[A-Z]{2}")) throw ApiException.invalid("나라는 두 글자 코드예요(예: KR)");
        r.setCountry(country);
        if (r.getDifficulty() == null) r.setDifficulty("EASY");
        r.setCoverUrl(null); // 가져온 사진은 저장하지 않는다
        r.setAdultOnly(false);
        r.setVerified(false);
        List<RecipeImporter.DraftIngredient> ins = d.ingredients() == null ? List.of() : d.ingredients();
        List<RecipeImporter.DraftStep> sts = d.steps() == null ? List.of() : d.steps();
        if (ins.size() > 100 || sts.size() > 100) throw ApiException.invalid("재료·순서는 각각 100개까지예요");
        List<RecipeDtos.Ingredient> ings = new ArrayList<>();
        for (var i : ins) {
            if (i == null || i.name() == null || i.name().isBlank()) continue;
            if (i.name().length() > 80 || (i.household() != null && i.household().length() > 100)) throw ApiException.invalid("재료 이름·분량이 너무 길어요");
            ings.add(ingredient(i.name().trim(), i.household(), i.grams() != null && i.grams() > 0 ? i.grams() : null, i.note()));
        }
        List<RecipeDtos.Step> steps = new ArrayList<>();
        for (var s : sts) {
            if (s == null || s.text() == null || s.text().isBlank()) continue;
            if (s.text().length() > 1000) throw ApiException.invalid("순서 한 단계는 1,000자까지예요");
            Integer timer = s.timerSeconds() != null && s.timerSeconds() > 0 && s.timerSeconds() <= 7 * 86400 ? s.timerSeconds() : null;
            steps.add(step(steps.size() + 1, s.text().trim(), timer));
        }
        r.setIngredients(ings);
        r.setSteps(steps);
        List<String> sources = new ArrayList<>();
        if (d.sourceUrl() != null && !d.sourceUrl().isBlank()) {
            if (!d.sourceUrl().matches("^https?://\\S{1,1990}$")) throw ApiException.invalid("원문 링크 형식이 올바르지 않아요");
            sources.add(d.sourceUrl().trim());
        }
        r.setSources(sources);
    }
}
