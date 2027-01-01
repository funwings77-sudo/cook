package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.pantry.CookableService;
import com.sotdam.api.pantry.PantryDtos;
import com.sotdam.api.publicdata.PublicImportEntities;
import com.sotdam.api.publicdata.PublicRecipeImporter;
import com.sotdam.api.recipe.RecipeRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * 실제 공개 레시피 파일 전체(1,100여 개)를 가져오는 시간과 '지금 만들 수 있는 요리' 분석 시간을 잰다.
 * 느려서 평소에는 건너뛴다: ./mvnw test -Dtest=V6PublicImportPerfTest -Dsotdam.perf=true -DargLine=-Xmx640m
 */
@EnabledIfSystemProperty(named = "sotdam.perf", matches = "true")
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:file:./target/v6perf/${random.uuid};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.storage.dir=target/test-uploads-v6perf",
        "sotdam.import.public-recipes=true"})
class V6PublicImportPerfTest {
    @Autowired PublicImportEntities.Runs runs;
    @Autowired PublicRecipeImporter importer;
    @Autowired RecipeRepository recipes;
    @Autowired CookableService cookable;

    @Autowired com.sotdam.api.recipe.RecipeService service;

    /** 운영처럼 파일 DB · 작은 힙에서 목록이 빨라야 한다(레시피를 통째로 정렬하면 수십 초) */
    @Test
    void 목록_시간() {
        for (int round = 0; round < 3; round++) for (String[] c : new String[][] {{"VERIFIED", null, null}, {"NEW", null, null}, {"VERIFIED", "ZZ", null}, {"VERIFIED", null, "김치"}}) {
            long a = System.nanoTime();
            var page = service.search(new com.sotdam.api.recipe.RecipeService.Query(c[2], null, c[1], null, null, null, c[0], 0, 24), null);
            long ms = (System.nanoTime() - a) / 1_000_000;
            System.out.println("v6 list " + round + " " + String.join("/", c[0], String.valueOf(c[1]), String.valueOf(c[2])) + " " + ms + "ms total " + page.total());
            if (round > 0) assertThat(ms).isLessThan(1_500);
        }
    }

    static PantryDtos.PantryEntry e(String n) { return new PantryDtos.PantryEntry(n, null, null, null, null, null); }

    @Test
    void 전체_파일_가져오기와_분석_시간() {
        var first = runs.findFirstByOrderByIdDesc().orElseThrow();
        long published = recipes.countByStatus("PUBLISHED");
        var again = importer.run();
        var q = new PantryDtos.CookableQuery(List.of(e("두부"), e("양파"), e("돼지고기"), e("감자"), e("달걀"), e("대파")),
                null, null, null, null, null, null, null, null, null, null, null, null, null);
        long c0 = System.nanoTime();
        var cold = cookable.analyze(null, q);
        long c1 = System.nanoTime();
        var warm = cookable.analyze(null, q);
        long c2 = System.nanoTime();
        Runtime rt = Runtime.getRuntime();
        long usedMb = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
        System.out.println("v6 perf: 처음 가져오기 " + first.getDurationMs() + "ms (새로 " + first.getCreatedCount() + ", 실패 " + first.getFailedCount()
                + "), 다시 가져오기 " + again.durationMs() + "ms (그대로 " + again.unchanged() + "), 공개 레시피 " + published
                + "개, 분석 첫 " + (c1 - c0) / 1_000_000 + "ms / 다음 " + (c2 - c1) / 1_000_000 + "ms (분석 " + warm.analyzedRecipes()
                + "개, READY " + warm.ready().size() + " ALMOST " + warm.almost().size() + "), 힙 사용 " + usedMb + "MB / 최대 " + rt.maxMemory() / (1024 * 1024) + "MB");
        assertThat(first.getCreatedCount()).isGreaterThan(1000);
        assertThat(first.getDurationMs()).isLessThan(20_000);
        assertThat(again.created() + again.updated()).isZero();
        assertThat(warm.analyzedRecipes()).isGreaterThan(1000);
        assertThat(cold.analyzedRecipes()).isEqualTo(warm.analyzedRecipes());
        assertThat((c2 - c1) / 1_000_000).isLessThan(500);
    }
}
