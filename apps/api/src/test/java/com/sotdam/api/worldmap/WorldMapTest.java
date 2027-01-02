package com.sotdam.api.worldmap;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.RecipeIndex;
import com.sotdam.api.recipe.RecipeRepository;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;

/** 세계 레시피 지도 · 요리책 시간 여행: 로그인 없이, 실제 레시피를 센 값만 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:worldmap;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.import.public-recipes=true", "sotdam.import.public-recipes-file=classpath:import/test-world-map.json", "sotdam.import.original-recipes-file=",
        "sotdam.ai.anthropic-key=", "sotdam.storage.dir=target-worldmap/test-uploads"})
class WorldMapTest {
    @LocalServerPort int port;
    @Autowired RecipeIndex index;
    @Autowired RecipeRepository recipes;
    final HttpClient http = HttpClient.newHttpClient();

    HttpResponse<String> raw(String path) throws Exception { return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).build(), HttpResponse.BodyHandlers.ofString()); }
    JsonNode get(String path) throws Exception {
        var r = raw(path);
        assertThat(r.statusCode()).as(path + " " + r.body()).isEqualTo(200);
        return Json.MAPPER.readTree(r.body());
    }
    static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }
    static int sum(JsonNode types) { int n = 0; for (JsonNode x : types) n += x.asInt(); return n; }

    @Test void 나라별_수는_공개된_레시피를_센_값이고_종류의_합과_같다() throws Exception {
        JsonNode w = get("/world-map");
        long open = index.published().stream().filter(r -> !r.adultOnly() && !r.country().isBlank() && !r.country().equals("ZZ")).count();
        assertThat(w.get("total").asLong()).isEqualTo(open).isPositive();
        int all = 0;
        for (JsonNode p : w.get("pins")) { all += p.get("count").asInt(); assertThat(sum(p.get("types"))).isEqualTo(p.get("count").asInt()); }
        assertThat(all).isEqualTo(w.get("total").asInt());
        assertThat(w.get("countries").asInt()).isEqualTo(w.get("pins").size());
    }

    @Test void 나라_상세와_목록의_수가_같고_거르기가_함께_걸린다() throws Exception {
        JsonNode c = get("/world-map/TR"), l = get("/world-map/TR/recipes?size=2");
        assertThat(l.get("total").asInt()).isEqualTo(c.get("count").asInt()).isPositive();
        for (JsonNode r : l.get("items")) assertThat(r.get("country").asString()).isEqualTo("TR");
        assertThat(c.get("rank").asInt()).isPositive();
        assertThat(get("/world-map/TR?old=true").get("count").asInt()).isLessThanOrEqualTo(c.get("count").asInt());
        JsonNode soup = get("/world-map?type=SOUP");
        for (JsonNode p : soup.get("pins")) assertThat(p.get("types").size()).isEqualTo(1);
        assertThat(get("/world-map?q=" + enc("없는요리이름")).get("total").asInt()).isZero();
        assertThat(raw("/world-map?type=NOPE").statusCode()).isEqualTo(422);
        assertThat(raw("/world-map/ZW").statusCode()).as("레시피가 없는 나라").isEqualTo(404);
    }

    @Test void 옛_요리책은_연도순이고_레시피에서_옛_계량을_본다() throws Exception {
        JsonNode s = get("/old-books");
        int last = 0, n = 0;
        for (JsonNode b : s.get("books")) { assertThat(b.get("year").asInt()).isGreaterThanOrEqualTo(last); last = b.get("year").asInt(); n += b.get("count").asInt(); }
        assertThat(s.get("total").asInt()).isEqualTo(n).isPositive();
        JsonNode b = get("/old-books/turabi-1864");
        assertThat(b.get("recipes").get("total").asInt()).isEqualTo(b.get("book").get("count").asInt());
        long id = b.get("recipes").get("items").get(0).get("id").asLong();
        JsonNode m = get("/recipes/" + id + "/old-measures");
        assertThat(m.get("book").get("year").asInt()).isEqualTo(1864);
        assertThat(m.get("measures").size()).isPositive();
        long other = recipes.findAll().stream().filter(r -> "PUBLISHED".equals(r.getStatus()) && r.getSourceKind() == null).findFirst().orElseThrow().getId();
        assertThat(raw("/recipes/" + other + "/old-measures").statusCode()).as("옛 책이 아니면 내용 없음").isEqualTo(204);
        assertThat(raw("/old-books/none").statusCode()).isEqualTo(404);
    }
}
