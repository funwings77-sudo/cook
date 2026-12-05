package com.sotdam.api.media;

import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.discovery.GuideEntity;
import com.sotdam.api.recipe.RecipeRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 시드 콘텐츠(레시피·클래스·가이드·마켓 상품)에 사진을 붙인다. 모든 시드가 끝난 뒤(ApplicationReady) 한 번 돌고,
 * 이미 사진이 있는 것(크리에이터가 올린 사진 포함)은 건드리지 않는다(멱등).
 */
@Component
@ConditionalOnProperty(name = "sotdam.seed.enabled", havingValue = "true")
public class ImageSeeder {
    private static final Logger log = LoggerFactory.getLogger(ImageSeeder.class);

    private final ImageCredits credits;
    private final RecipeRepository recipes;
    private final ClassCourseRepository classes;
    private final GuideEntity.Repo guides;
    private final CommerceRepos.Products products;

    public ImageSeeder(ImageCredits credits, RecipeRepository recipes, ClassCourseRepository classes, GuideEntity.Repo guides, CommerceRepos.Products products) {
        this.products = products;
        this.credits = credits;
        this.recipes = recipes;
        this.classes = classes;
        this.guides = guides;
    }

    private static boolean empty(String s) { return s == null || s.isBlank(); }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void attach() {
        int n = 0;
        for (ImageCredits.Entry e : credits.entries()) {
            String url = credits.urlOf(e);
            switch (e.kind()) {
                case "RECIPE" -> {
                    var r = recipes.findBySlug(e.key()).orElse(null);
                    if (r != null && empty(r.getCoverUrl())) { r.setCoverUrl(url); recipes.save(r); n++; }
                }
                case "CLASS" -> {
                    for (var c : classes.findAll()) {
                        if (e.key().equals(c.getTitle()) && empty(c.getCoverUrl())) { c.setCoverUrl(url); classes.save(c); n++; }
                    }
                }
                case "GUIDE" -> {
                    var g = guides.findById(e.key()).orElse(null);
                    if (g != null && empty(g.getCoverUrl())) { g.setCoverUrl(url); guides.save(g); n++; }
                }
                case "PRODUCT" -> {
                    for (var pr : products.findAll()) {
                        if (e.key().equals(pr.getTitle()) && empty(pr.getImageUrl())) { pr.setImageUrl(url); products.save(pr); n++; }
                    }
                }
                default -> log.warn("알 수 없는 사진 종류: {}", e.kind());
            }
        }
        if (n > 0) log.info("시드 사진 {}개 연결", n);
    }
}
