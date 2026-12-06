package com.sotdam.api.publicdata;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * 재료 고르는 법: 농촌진흥청 「농식품 이달의 식재료」 식재료 정보(고르는 법·손질과 보관·먹는 법·제철 달)를
 * 레시피 재료 이름에 맞춰 붙인다. 자료는 tools/import/build_ingredient_guides.py 가 만든 import/ingredient-guides.json.
 */
@RestController
public class IngredientGuides {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Guide(int id, String name, List<String> match, boolean exactOnly, List<Integer> months,
                        List<String> choose, List<String> prep, List<String> eat) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Source(String name, String url, String license, String attribution) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record GuideFile(Source source, List<Guide> guides, Map<String, List<Integer>> monthRecipes) {}

    /** 레시피 재료 하나에 맞은 안내(ingredient: 레시피에 적힌 재료 이름) */
    public record GuideView(String ingredient, String name, List<Integer> months, List<String> choose, List<String> prep, List<String> eat) {}
    public record RecipeGuides(List<GuideView> guides, Source source) {}

    static final int MAX_PER_RECIPE = 6;

    private final RecipeRepository recipes;
    private final UserRepository users;
    private final GuideFile file;

    public IngredientGuides(RecipeRepository recipes, UserRepository users) {
        this.recipes = recipes;
        this.users = users;
        this.file = load();
    }

    static GuideFile load() {
        var res = new ClassPathResource("import/ingredient-guides.json");
        if (!res.exists()) return new GuideFile(null, List.of(), Map.of());
        try (InputStream in = res.getInputStream()) {
            GuideFile f = Json.read(new String(in.readAllBytes(), StandardCharsets.UTF_8), GuideFile.class);
            return new GuideFile(f.source(), f.guides() == null ? List.of() : f.guides(), f.monthRecipes() == null ? Map.of() : f.monthRecipes());
        } catch (IOException e) {
            return new GuideFile(null, List.of(), Map.of());
        }
    }

    static String norm(String s) { return s == null ? "" : s.replaceAll("[\\s()\\[\\]·,]", ""); }

    /**
     * 재료 이름에 맞는 안내를 고른다. 가장 긴 이름이 맞은 것을 쓴다(예: '풋마늘'은 '마늘'보다 '풋마늘').
     * 한 글자 이름(무·배·감 등)과 요리 이름 같은 것(exactOnly)은 재료 이름이 그것과 똑같거나, 띄어 쓴 마지막 낱말일 때만.
     */
    static Guide match(List<Guide> guides, String ingredient) {
        String n = norm(ingredient);
        if (n.isEmpty()) return null;
        String[] words = ingredient.trim().split("\\s+");
        String last = norm(words[words.length - 1]);
        Guide best = null;
        int bestLen = 0;
        for (Guide g : guides) {
            for (String m : g.match() == null ? List.<String>of() : g.match()) {
                String k = norm(m);
                if (k.isEmpty()) continue;
                boolean hit = g.exactOnly() ? (n.equals(k) || last.equals(k)) : n.contains(k);
                if (hit && k.length() > bestLen) { best = g; bestLen = k.length(); }
            }
        }
        return best;
    }

    static List<GuideView> forIngredients(List<Guide> guides, List<String> names) {
        Map<Integer, GuideView> out = new LinkedHashMap<>();
        for (String name : names) {
            Guide g = match(guides, name);
            if (g == null || out.containsKey(g.id())) continue;
            out.put(g.id(), new GuideView(name, g.name(), g.months(), g.choose(), g.prep(), g.eat()));
            if (out.size() >= MAX_PER_RECIPE) break;
        }
        return new ArrayList<>(out.values());
    }

    /** 이 달 제철로 소개된 식재료(제철 화면) */
    public List<GuideView> foodsOfMonth(int month) {
        return file.guides().stream().filter(g -> g.months() != null && g.months().contains(month))
                .map(g -> new GuideView(g.name(), g.name(), g.months(), g.choose(), g.prep(), g.eat())).toList();
    }

    /** 이 달에 농진청이 추천한 레시피의 originalId */
    public java.util.Set<String> recipeIdsOfMonth(int month) {
        java.util.Set<String> out = new java.util.HashSet<>();
        file.monthRecipes().forEach((id, ms) -> { if (ms != null && ms.contains(month)) out.add(id); });
        return out;
    }

    public Source source() { return file.source(); }

    private boolean adult() { return CurrentUser.idOptional().flatMap(users::findById).map(User::isAdultVerified).orElse(false); }

    /** 공개: 이 레시피 재료의 고르는 법·손질과 보관·먹는 법 */
    @GetMapping("/api/v1/recipes/{id}/guides")
    @Transactional(readOnly = true)
    public ResponseEntity<RecipeGuides> guides(@PathVariable long id) {
        Long uid = CurrentUser.idOptional().orElse(null);
        Recipe r = recipes.findById(id).filter(x -> "PUBLISHED".equals(x.getStatus()) || (uid != null && uid.equals(x.getCreatorId())))
                .orElseThrow(() -> ApiException.notFound("레시피"));
        if (r.isAdultOnly() && !adult() && !r.getCreatorId().equals(uid)) throw ApiException.adultRequired();
        List<String> names = r.getIngredients().stream().map(RecipeDtos.Ingredient::name).toList();
        List<GuideView> list = forIngredients(file.guides(), names);
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(10)).cachePublic())
                .body(new RecipeGuides(list, list.isEmpty() ? null : file.source()));
    }
}
