package com.sotdam.api.publicdata;

import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** 시작할 때 할 일: 공개 레시피 가져오기(설정이 켜졌을 때만) · 1인분 열량 칸 채우기(V9 이전에 저장된 레시피). */
public final class PublicRecipeStartup {
    private PublicRecipeStartup() {}

    /** sotdam.import.public-recipes=true 일 때만(개발·시드). 시드(ApplicationRunner)가 모두 끝난 뒤, 재료 무게 채우기(@Order 100) 전에 돈다. */
    @Component
    @ConditionalOnProperty(name = "sotdam.import.public-recipes", havingValue = "true")
    static class Importer {
        private static final Logger log = LoggerFactory.getLogger(Importer.class);
        private final PublicRecipeImporter importer;

        Importer(PublicRecipeImporter importer) { this.importer = importer; }

        @EventListener(ApplicationReadyEvent.class)
        @Order(50)
        public void onReady() {
            try {
                importer.run();
            } catch (RuntimeException e) {
                log.warn("공개 레시피 가져오기 건너뜀: {}", e.getMessage());
            }
        }
    }

    /** 1인분 열량(kcal_per_serving)이 빈 레시피를 한 번 채운다 — 저장 훅은 이후 저장마다 다시 계산한다. updatedAt은 건드리지 않는다. */
    @Component
    static class KcalBackfill {
        private static final Logger log = LoggerFactory.getLogger(KcalBackfill.class);
        private final EntityManager em;
        private final TransactionTemplate tx;

        KcalBackfill(EntityManager em, TransactionTemplate tx) {
            this.em = em;
            this.tx = tx;
        }

        @EventListener(ApplicationReadyEvent.class)
        @Order(40)
        public void onReady() {
            try {
                Integer n = tx.execute(s -> {
                    int count = 0;
                    for (Object[] row : em.createQuery("select r.id, r.officialKcal, r.nutrition, r.servings from Recipe r "
                            + "where r.kcalPerServing is null and (r.officialKcal is not null or r.nutrition is not null)", Object[].class).getResultList()) {
                        Integer k = Recipe.kcalPerServingOf((Integer) row[1], (RecipeDtos.Nutrition) row[2], (Integer) row[3]);
                        if (k == null) continue;
                        count += em.createQuery("update Recipe r set r.kcalPerServing = :k where r.id = :id").setParameter("k", k).setParameter("id", row[0]).executeUpdate();
                    }
                    return count;
                });
                if (n != null && n > 0) log.info("1인분 열량 채움: {}개", n);
            } catch (RuntimeException e) {
                log.warn("1인분 열량 채우기 건너뜀: {}", e.getMessage());
            }
        }
    }
}
