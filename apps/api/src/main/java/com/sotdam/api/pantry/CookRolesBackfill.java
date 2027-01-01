package com.sotdam.api.pantry;

import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import jakarta.persistence.EntityManager;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 시작할 때 재료 무게가 비었거나 재료 수와 안 맞는 레시피만 채운다(여러 번 돌아도 같은 결과).
 * 수정 시각(updatedAt)을 건드리지 않도록 엔티티 저장 대신 한 줄 update를 쓴다.
 */
@Component
public class CookRolesBackfill {
    private static final Logger log = LoggerFactory.getLogger(CookRolesBackfill.class);
    private final RecipeRepository recipes;
    private final IngredientService dict;
    private final EntityManager em;
    private final TransactionTemplate tx;

    public CookRolesBackfill(RecipeRepository recipes, IngredientService dict, EntityManager em, TransactionTemplate tx) {
        this.recipes = recipes;
        this.dict = dict;
        this.em = em;
        this.tx = tx;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Order(100)
    public void onReady() {
        try {
            int n = run();
            if (n > 0) log.info("레시피 재료 무게 채움: {}개", n);
        } catch (RuntimeException e) {
            log.warn("레시피 재료 무게 채우기 건너뜀: {}", e.getMessage());
        }
    }

    public int run() {
        if (dict.all().isEmpty()) return 0;
        Integer n = tx.execute(s -> {
            int count = 0;
            for (Recipe r : recipes.findByTextLanguageIsNull()) {
                List<RecipeDtos.Ingredient> ings = r.getIngredients() == null ? List.of() : r.getIngredients();
                if (CookRules.decode(r.getIngredientRoles()).size() == ings.size()) continue;
                List<RecipeDtos.Ingredient> linked = new ArrayList<>(ings.size());
                for (RecipeDtos.Ingredient i : ings)
                    linked.add(i.ingredientSlug() != null ? i : i.withSlug(dict.matchSlug(i.name())));
                String roles = CookRules.encode(CookRules.inferRoles(linked, slug -> dict.find(slug).orElse(null)));
                em.detach(r);
                em.createQuery("update Recipe r set r.ingredientRoles = :roles where r.id = :id")
                        .setParameter("roles", roles).setParameter("id", r.getId()).executeUpdate();
                count++;
            }
            return count;
        });
        return n == null ? 0 : n;
    }
}
