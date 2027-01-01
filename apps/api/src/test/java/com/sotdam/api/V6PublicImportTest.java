package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.publicdata.PublicRecipeImporter;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * v6 공개 레시피 가져오기: 작은 고정 파일(src/test/resources/import/test-public-recipes.json — tools/import/testdata 로 만든 것)로
 * 멱등·중복 제외·식약처 재료 다시 나누기·출처·공식 열량·거르기·정렬·출처 화면·원문·성인 전용·새 재료 후보·지금 만들 수 있는 요리를 실제 HTTP로 확인.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v6public;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.storage.dir=target/test-uploads-v6",
        "sotdam.import.public-recipes=true",
        "sotdam.import.public-recipes-file=classpath:import/test-public-recipes.json",
        "sotdam.import.original-recipes-file="})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class V6PublicImportTest {
    @LocalServerPort int port;
    @Autowired PublicRecipeImporter importer;
    @Autowired RecipeRepository recipes;
    final HttpClient http = HttpClient.newHttpClient();

    record Res(int status, JsonNode body) {}

    Res call(String method, String path, String token, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode n = null;
        if (!r.body().isBlank() && r.headers().firstValue("Content-Type").orElse("").contains("json")) n = Json.MAPPER.readTree(r.body());
        return new Res(r.statusCode(), n);
    }

    JsonNode ok(Res r) {
        assertThat(r.status()).as(String.valueOf(r.body())).isBetween(200, 201);
        return r.body();
    }

    JsonNode get(String path, String token) throws Exception { return ok(call("GET", path, token, null)); }

    String login(String email) throws Exception {
        return ok(call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!"))).get("accessToken").asText();
    }

    static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    Recipe byOriginal(String id) {
        return recipes.findAll().stream().filter(r -> id.equals(r.getSourceOriginalId())).findFirst().orElse(null);
    }

    long idOf(String originalId) { return Objects.requireNonNull(byOriginal(originalId), originalId).getId(); }

    /** 검색 결과 카드들(최대 50) */
    List<JsonNode> items(String query, String token) throws Exception {
        JsonNode page = get("/recipes?size=50&" + query, token);
        return StreamSupport.stream(page.get("items").spliterator(), false).toList();
    }

    static List<Long> ids(List<JsonNode> cards) { return cards.stream().map(c -> c.get("id").asLong()).toList(); }

    @Test @Order(1)
    void 시작할_때_가져오고_다시_돌려도_그대로() {
        // 시작 때 이미 한 번 돌았다: 식약처 3 + 번역 2 = 5개(중복 1·증류 1·번역 없음 1·번역가 건너뜀 1 제외)
        assertThat(recipes.findAll().stream().filter(Recipe::isPublicSource).count()).isEqualTo(5);
        var again = importer.run();
        assertThat(again.created()).isZero();
        assertThat(again.updated()).isZero();
        assertThat(again.unchanged()).isEqualTo(5);
        assertThat(again.failed()).isZero();
        assertThat(byOriginal("KR-MFDS-90003")).as("중복은 하나만").isNull();
        assertThat(byOriginal("KR-MFDS-90005")).as("증류 레시피 제외").isNull();
        assertThat(byOriginal("WD-BASED-test-untranslated")).isNull();
        assertThat(byOriginal("WD-DANMUNZ-test-skipme")).isNull();
    }

    /** 번역하지 않은 원문 레시피(.jsonl.gz): 그대로 보이고, 재료를 모르므로 알레르기·식단·못 먹는 재료를 고르면 빠진다 */
    @Test @Order(99)
    void 원문_레시피는_원문_그대로_보이고_알레르기_거르기에서는_빠진다() throws Exception {
        Path main = Files.createTempFile("v6-main", ".json"), gz = Files.createTempFile("v6-orig", ".jsonl.gz");
        Files.write(main, new ClassPathResource("import/test-public-recipes.json").getContentAsByteArray());
        String head = "{\"format\":1,\"sources\":[{\"key\":\"WB_IT\",\"kind\":\"OPEN_LICENSE\",\"name\":\"Wikibooks IT\",\"url\":\"https://it.wikibooks.org/\",\"license\":\"CC BY-SA 4.0\",\"attribution\":\"a\"}],\"summary\":{}}";
        String one = "{\"originalId\":\"ORG-itwb-1\",\"sourceKey\":\"WB_IT\",\"title\":\"Frittata di prova\",\"country\":\"IT\",\"category\":\"COOKING\",\"level\":\"EASY\",\"minutes\":20,\"ingredients\":[{\"name\":\"3 uova\"},{\"name\":\"latte\",\"amount\":\"100ml\"}],"
                + "\"steps\":[{\"text\":\"Sbattere le uova con il latte.\"},{\"text\":\"Cuocere per 5 minuti.\",\"timerSeconds\":300}],\"textLanguage\":\"it\",\"hash\":\"h1\","
                + "\"source\":{\"kind\":\"OPEN_LICENSE\",\"name\":\"Wikibooks IT\",\"url\":\"https://it.wikibooks.org/wiki/x\",\"license\":\"CC BY-SA 4.0\",\"attribution\":\"a\",\"originalLanguage\":\"it\"}}";
        try (var out = new java.util.zip.GZIPOutputStream(Files.newOutputStream(gz))) { out.write((head + "\n" + one + "\n").getBytes(java.nio.charset.StandardCharsets.UTF_8)); }
        var res = importer.run(new FileSystemResource(main), new FileSystemResource(gz));
        assertThat(res.created()).isEqualTo(1);
        assertThat(res.failed()).isZero();
        long id = idOf("ORG-itwb-1");
        JsonNode d = get("/recipes/" + id, null);
        assertThat(d.get("title").asText()).isEqualTo("Frittata di prova");
        assertThat(d.get("source").get("textLanguage").asText()).isEqualTo("it");
        assertThat(d.get("source").has("translated")).isFalse();
        assertThat(d.get("summary").asText()).startsWith("이탈리아어로 적힌 원문 레시피");
        assertThat(d.get("ingredients").get(1).get("household").asText()).isEqualTo("100ml");
        assertThat(d.get("allergens")).isEmpty();
        assertThat(d.get("diets")).as("모르는 재료로 비건이라고 하지 않는다").isEmpty();
        assertThat(ids(items("q=Frittata", null))).containsExactly(id);
        assertThat(ids(items("q=Frittata&allergenFree=EGG", null))).as("달걀이 있는지 모르니 빼고 보여 준다").isEmpty();
        assertThat(ids(items("q=Frittata&exclude=" + java.net.URLEncoder.encode("달걀", java.nio.charset.StandardCharsets.UTF_8), null))).isEmpty();
        JsonNode text = get("/recipes/" + id + "/text?lang=en", null);
        assertThat(text.get("lang").asText()).isEqualTo("it");
        assertThat(text.get("source").asText()).as("AI 번역을 부르지 않는다").isEqualTo("CONTENT");
        var again = importer.run(new FileSystemResource(main), new FileSystemResource(gz));
        assertThat(again.created() + again.updated() + again.removed()).isZero();
        Files.deleteIfExists(main);
        Files.deleteIfExists(gz);
    }

    @Test @Order(2)
    void 식약처_재료를_원문에서_다시_나누고_출처와_공식_열량을_보여_준다() throws Exception {
        JsonNode d = get("/recipes/" + idOf("KR-MFDS-90001"), null);
        assertThat(d.get("title").asText()).isEqualTo("고구마맛탕");
        JsonNode first = d.get("ingredients").get(0);
        assertThat(first.get("name").asText()).isEqualTo("고구마");
        assertThat(first.get("grams").asDouble()).isEqualTo(100.0);
        assertThat(first.get("household").asText()).isEqualTo("100g(1/2개)");
        List<String> names = StreamSupport.stream(d.get("ingredients").spliterator(), false).map(i -> i.get("name").asText()).toList();
        assertThat(names).containsExactly("고구마", "식용유", "설탕", "물엿", "검은깨");
        assertThat(names).noneMatch(n -> n.contains("(") || n.contains(")"));
        assertThat(d.get("ingredients").get(2).get("household").asText()).isEqualTo("20g(1⅓큰술)");
        // 출처 띠 · 공식 열량 · 조리법 · 음식 종류 · 시간은 추정
        assertThat(d.get("source").get("kind").asText()).isEqualTo("PUBLIC_DATA");
        assertThat(d.get("source").get("name").asText()).isEqualTo("식품의약품안전처 조리식품의 레시피 DB");
        assertThat(d.get("source").get("license").asText()).contains("공공데이터");
        assertThat(d.get("source").get("attribution").asText()).contains("식품의약품안전처");
        assertThat(d.get("source").has("translated")).isFalse();
        assertThat(d.get("officialKcal").asInt()).isEqualTo(250);
        assertThat(d.get("cookingMethod").asText()).isEqualTo("FRY");
        assertThat(d.get("course").asText()).isEqualTo("SIDE");
        assertThat(d.get("minutesEstimated").asBoolean()).isTrue();
        assertThat(d.get("access").asText()).isEqualTo("FREE");
        assertThat(d.get("locked").asBoolean()).isFalse();
        assertThat(d.has("original")).as("한국어 레시피에는 원문 없음").isFalse();
        assertThat(d.get("sources").get(0).asText()).contains("식품의약품안전처");
        assertThat(d.get("steps").get(1).get("timerSeconds").asInt()).isEqualTo(300);
        // 작성자는 시스템 계정(기관을 사칭하지 않는다)
        JsonNode c = d.get("creator");
        assertThat(c.get("displayName").asText()).isEqualTo("솥담 공개 레시피");
        assertThat(c.get("handle").asText()).isEqualTo("sotdam-public");
        assertThat(c.get("kind").asText()).isEqualTo("SYSTEM");
        assertThat(c.get("verified").asBoolean()).isTrue();
        // 재료 사전 연결(저장 훅) — 두부 → tofu
        JsonNode soup = get("/recipes/" + idOf("KR-MFDS-90002"), null);
        assertThat(soup.get("ingredients").get(0).get("ingredientSlug").asText()).isNotBlank();
        assertThat(soup.get("allergens")).isNotNull();
        // 카드에도 출처·공식 열량·조리법
        JsonNode card = items("q=" + enc("고구마맛탕"), null).getFirst();
        assertThat(card.get("source").get("kind").asText()).isEqualTo("PUBLIC_DATA");
        assertThat(card.get("officialKcal").asInt()).isEqualTo(250);
        assertThat(card.get("cookingMethod").asText()).isEqualTo("FRY");
    }

    @Test @Order(3)
    void 번역_레시피에만_원문이_있다() throws Exception {
        JsonNode d = get("/recipes/" + idOf("WD-BASED-test-pancakes"), null);
        assertThat(d.get("title").asText()).isEqualTo("간단 팬케이크");
        assertThat(d.get("source").get("kind").asText()).isEqualTo("PUBLIC_DOMAIN");
        assertThat(d.get("source").get("translated").asBoolean()).isTrue();
        assertThat(d.get("original").get("language").asText()).isEqualTo("en");
        assertThat(d.get("original").get("title").asText()).isEqualTo("Simple Pancakes");
        assertThat(d.get("original").get("ingredients").get(0).asText()).isEqualTo("1 cup flour");
        assertThat(d.get("original").get("steps").size()).isEqualTo(2);
        assertThat(d.has("officialKcal")).isFalse();
        assertThat(d.has("minutesEstimated")).isFalse();
        assertThat(d.get("ingredients").get(3).get("role").asText()).isEqualTo("OPTIONAL");
        assertThat(d.get("country").asText()).isEqualTo("US");
    }

    @Test @Order(4)
    void 성인_전용_번역_레시피는_성인에게만() throws Exception {
        long rum = idOf("WD-BASED-test-rum-cake");
        assertThat(ids(items("source=PUBLIC", null))).doesNotContain(rum);
        assertThat(call("GET", "/recipes/" + rum, null, null).status()).isEqualTo(403);
        assertThat(ids(items("source=PUBLIC", login("free@sotdam.dev")))).doesNotContain(rum);
        String adult = login("user@sotdam.dev");
        assertThat(ids(items("source=PUBLIC", adult))).contains(rum);
        JsonNode d = get("/recipes/" + rum, adult);
        assertThat(d.get("adultOnly").asBoolean()).isTrue();
        assertThat(d.get("tips").get(0).asText()).contains("성인");
        assertThat(d.get("category").asText()).isEqualTo("BAKING");
    }

    @Test @Order(5)
    void 조리법_음식종류_열량_출처로_거르고_열량_낮은_순() throws Exception {
        long sweet = idOf("KR-MFDS-90001"), soup = idOf("KR-MFDS-90002"), steam = idOf("KR-MFDS-90004"), pancake = idOf("WD-BASED-test-pancakes");
        assertThat(ids(items("cookingMethod=STEAM", null))).containsExactly(steam);
        assertThat(ids(items("cookingMethod=boil&source=PUBLIC", null))).containsExactly(soup);
        assertThat(ids(items("course=SOUP&source=PUBLIC", null))).containsExactly(soup);
        List<Long> light = ids(items("maxKcal=200&source=PUBLIC", null));
        assertThat(light).contains(soup).doesNotContain(sweet, steam);
        List<JsonNode> pub = items("source=PUBLIC", null);
        assertThat(pub).allMatch(c -> c.has("source"));
        assertThat(ids(pub)).containsExactlyInAnyOrder(sweet, soup, steam, pancake);
        List<JsonNode> creators = items("source=CREATOR", null);
        assertThat(creators).isNotEmpty().noneMatch(c -> c.has("source"));
        // 열량 낮은 순: 120 → 250 → 380 (모르는 것은 뒤로)
        List<Long> byKcal = ids(items("sort=KCAL_ASC&source=PUBLIC&country=KR", null));
        assertThat(byKcal).containsExactly(soup, sweet, steam);
    }

    @Test @Order(6)
    void 레시피_출처_화면과_마스터_현황() throws Exception {
        JsonNode credits = get("/credits/recipes", null);
        Map<String, JsonNode> byName = new HashMap<>();
        credits.forEach(c -> byName.put(c.get("name").asText(), c));
        assertThat(byName.get("식품의약품안전처 조리식품의 레시피 DB").get("count").asLong()).isEqualTo(3);
        assertThat(byName.get("식품의약품안전처 조리식품의 레시피 DB").get("attribution").asText()).contains("data.go.kr/data/15060073");
        assertThat(byName.get("based.cooking").get("count").asLong()).isEqualTo(2);
        assertThat(byName.get("based.cooking").get("license").asText()).contains("퍼블릭 도메인");
        assertThat(byName.get("based.cooking").get("url").asText()).startsWith("https://");

        String master = login("master@sotdam.dev");
        assertThat(call("GET", "/master/public-import", login("user@sotdam.dev"), null).status()).isEqualTo(403);
        JsonNode st = get("/master/public-import", master);
        JsonNode mfds = StreamSupport.stream(st.get("sources").spliterator(), false).filter(s -> s.get("key").asText().equals("MFDS")).findFirst().orElseThrow();
        assertThat(mfds.get("input").asInt()).isEqualTo(5);
        assertThat(mfds.get("kept").asInt()).isEqualTo(3);
        assertThat(mfds.get("droppedDuplicates").asInt()).isEqualTo(1);
        assertThat(mfds.get("skipped").get("DISTILLATION").asInt()).isEqualTo(1);
        assertThat(mfds.get("published").asLong()).isEqualTo(3);
        assertThat(st.get("dropped").get(0).get("id").asText()).isEqualTo("KR-MFDS-90003");
        assertThat(st.get("dropped").get(0).get("keptId").asText()).isEqualTo("KR-MFDS-90002");
        assertThat(StreamSupport.stream(st.get("skipped").spliterator(), false).map(s -> s.get("reason").asText()))
                .contains("DISTILLATION", "NO_TRANSLATION");
        assertThat(st.get("lastRun").get("unchanged").asInt()).isEqualTo(5);
        // 사전에 없는 재료는 새 재료 후보로(자동 추가하지 않음)
        JsonNode cand = StreamSupport.stream(st.get("candidates").spliterator(), false)
                .filter(c -> c.get("name").asText().equals("솥담시험잎")).findFirst().orElseThrow();
        assertThat(cand.get("count").asInt()).isEqualTo(1);
        assertThat(cand.get("sampleRecipeIds").get(0).asLong()).isEqualTo(idOf("KR-MFDS-90002"));
        assertThat(cand.get("nowMatched").asBoolean()).isFalse();
        assertThat(StreamSupport.stream(st.get("candidates").spliterator(), false).map(c -> c.get("name").asText())).doesNotContain("두부", "된장");
        assertThat(get("/ingredients?q=" + enc("솥담시험잎"), null).size()).isZero();
    }

    @Test @Order(7)
    void 지금_만들_수_있는_요리에서_공개_레시피를_찾는다() throws Exception {
        List<Map<String, Object>> items = List.of(Map.of("name", "두부"), Map.of("name", "애호박"), Map.of("name", "된장"), Map.of("name", "대파"));
        JsonNode res = ok(call("POST", "/pantry/cookable", null, Map.of("items", items)));
        List<JsonNode> found = new ArrayList<>();
        for (String tier : List.of("ready", "almost", "shopping")) res.get(tier).forEach(found::add);
        JsonNode soup = found.stream().filter(x -> x.get("recipe").get("id").asLong() == idOf("KR-MFDS-90002")).findFirst().orElseThrow();
        assertThat(soup.get("tier").asText()).isIn("READY", "ALMOST");
        assertThat(soup.get("recipe").get("source").get("kind").asText()).isEqualTo("PUBLIC_DATA");
        assertThat(soup.get("recipe").get("course").asText()).isEqualTo("SOUP");
        assertThat(soup.get("recipe").get("cookingMethod").asText()).isEqualTo("BOIL");
        // 음식 종류·조리법·출처로 거르기
        JsonNode onlySide = ok(call("POST", "/pantry/cookable", null, Map.of("items", items, "course", "SIDE")));
        for (String tier : List.of("ready", "almost", "shopping")) onlySide.get(tier).forEach(x -> assertThat(x.get("recipe").get("course").asText()).isEqualTo("SIDE"));
        JsonNode onlyCreators = ok(call("POST", "/pantry/cookable", null, Map.of("items", items, "source", "CREATOR")));
        for (String tier : List.of("ready", "almost", "shopping")) onlyCreators.get(tier).forEach(x -> assertThat(x.get("recipe").has("source")).isFalse());
        // 재료 무게: 원문 '장식' 묶음 → 고명, 통깨 약간 → 고명
        JsonNode chicken = ok(call("POST", "/pantry/cookable", null, Map.of("items", List.of(Map.of("name", "닭가슴살"), Map.of("name", "양파")),
                "maxMissing", 5, "cookingMethod", "STEAM")));
        List<JsonNode> cs = new ArrayList<>();
        for (String tier : List.of("ready", "almost", "shopping")) chicken.get(tier).forEach(cs::add);
        JsonNode steam = cs.stream().filter(x -> x.get("recipe").get("id").asLong() == idOf("KR-MFDS-90004")).findFirst().orElseThrow();
        Map<String, String> roles = new HashMap<>();
        steam.get("ingredients").forEach(m -> roles.put(m.get("name").asText(), m.get("role").asText()));
        assertThat(roles).containsEntry("쪽파", "GARNISH").containsEntry("통깨", "GARNISH").containsEntry("닭가슴살", "MAIN");
    }

    @Test @Order(7)
    void 이용후기_고치기_지우기와_별점_평균() throws Exception {
        String f = login("free@sotdam.dev"), u = login("user@sotdam.dev");
        long id = idOf("KR-MFDS-90002");
        assertThat(call("POST", "/me/cooks", f, Map.of("recipeId", id, "public", true)).status()).isEqualTo(422); // 빈 후기
        long c = ok(call("POST", "/me/cooks", f, Map.of("recipeId", id, "rating", 5, "public", true, "comment", "맛있어요"))).get("id").asLong();
        long c2 = ok(call("POST", "/me/cooks", u, Map.of("recipeId", id, "rating", 3, "public", true))).get("id").asLong();
        JsonNode p = ok(call("GET", "/recipes/" + id + "/cooks", f, null));
        assertThat(p.get("ratingCount").asInt()).isEqualTo(2);
        assertThat(p.get("rating").asDouble()).isEqualTo(4.0);
        assertThat(p.get("mine").get("id").asLong()).isEqualTo(c);
        assertThat(p.get("mine").get("mine").asBoolean()).isTrue();

        assertThat(call("PUT", "/me/cooks/" + c, u, Map.of("rating", 1)).status()).isEqualTo(404); // 남의 후기
        assertThat(call("DELETE", "/me/cooks/" + c, u, null).status()).isEqualTo(404);
        assertThat(call("PUT", "/me/cooks/" + c, null, Map.of("rating", 1)).status()).isEqualTo(401);
        assertThat(ok(call("PUT", "/me/cooks/" + c, f, Map.of("rating", 4, "comment", "두 번째는 덜 짜게"))).get("comment").asText()).isEqualTo("두 번째는 덜 짜게");
        assertThat(ok(call("GET", "/recipes/" + id + "/cooks", null, null)).get("rating").asDouble()).isEqualTo(3.5);

        assertThat(call("DELETE", "/me/cooks/" + c, f, null).status()).isEqualTo(204);
        p = ok(call("GET", "/recipes/" + id + "/cooks", f, null));
        assertThat(p.get("total").asInt()).isEqualTo(1);
        assertThat(p.get("ratingCount").asInt()).isEqualTo(1);
        assertThat(p.get("rating").asDouble()).isEqualTo(3.0);
        assertThat(p.hasNonNull("mine")).isFalse();
        long again = ok(call("POST", "/me/cooks", f, Map.of("recipeId", id, "rating", 5, "public", true))).get("id").asLong(); // 지운 뒤 다시 쓰기
        assertThat(ok(call("GET", "/recipes/" + id + "/cooks", f, null)).get("ratingCount").asInt()).isEqualTo(2);
        for (var x : List.of(new Object[]{again, f}, new Object[]{c2, u})) assertThat(call("DELETE", "/me/cooks/" + x[0], (String) x[1], null).status()).isEqualTo(204);
        assertThat(ok(call("GET", "/recipes/" + id + "/cooks", null, null)).get("ratingCount").asInt()).isZero();
    }

    @Test @Order(7)
    void 나라를_여러_개_골라_찾는다() throws Exception {
        long kr = get("/recipes?size=1&country=KR", null).get("total").asLong(), jp = get("/recipes?size=1&country=JP", null).get("total").asLong();
        assertThat(kr).isPositive();
        assertThat(jp).isPositive();
        JsonNode both = get("/recipes?size=50&sort=NEW&country=kr,JP,KR", null);
        assertThat(both.get("total").asLong()).isEqualTo(kr + jp);
        for (JsonNode c : both.get("items")) assertThat(c.get("country").asText()).isIn("KR", "JP");
        assertThat(get("/recipes?size=1&country=", null).get("total").asLong()).isEqualTo(get("/recipes?size=1", null).get("total").asLong());
        long themesKr = 0, themesBoth = 0;
        for (JsonNode c : get("/recipes/themes?country=KR", null)) themesKr += c.get("count").asLong();
        for (JsonNode c : get("/recipes/themes?country=KR,JP", null)) themesBoth += c.get("count").asLong();
        assertThat(themesBoth).isGreaterThanOrEqualTo(themesKr);
        for (JsonNode c : get("/recipes/regions?country=KR,JP", null)) assertThat(c.get("country").asText()).isIn("KR", "JP");
        // 지역별 수 + 지역 정보 없음(NONE) = 나라 전체 수
        long byRegion = 0;
        for (JsonNode c : get("/recipes/regions?country=KR", null)) byRegion += c.get("count").asLong();
        long none = get("/recipes?size=1&country=KR&region=NONE", null).get("total").asLong();
        assertThat(byRegion).isPositive();
        assertThat(byRegion + none).isEqualTo(kr);
        for (JsonNode c : get("/recipes?size=50&country=KR&region=NONE", null).get("items")) assertThat(c.path("region").asText("")).isEmpty();
    }

    @Test @Order(7)
    void 단계_사진_있는_레시피만_찾기() throws Exception {
        long soup = idOf("KR-MFDS-90002"), steam = idOf("KR-MFDS-90004");
        assertThat(ids(items("stepPhotos=true&source=PUBLIC", null))).isEmpty();
        setStepImage(steam, "https://files.example/step.png#ai"); // AI 그림은 세지 않는다
        setStepImage(soup, "/seed/public/kr-steps/1-1.webp");
        assertThat(ids(items("stepPhotos=true&source=PUBLIC", null))).containsExactly(soup);
        assertThat(ids(items("stepPhotos=false&source=PUBLIC", null))).contains(soup, steam);
        setStepImage(soup, null);
        setStepImage(steam, null);
        assertThat(ids(items("stepPhotos=true&source=PUBLIC", null))).isEmpty();
    }

    void setStepImage(long id, String url) {
        Recipe r = recipes.findById(id).orElseThrow();
        List<com.sotdam.api.recipe.RecipeDtos.Step> steps = new ArrayList<>(r.getSteps());
        var s = steps.get(0);
        steps.set(0, new com.sotdam.api.recipe.RecipeDtos.Step(s.order(), s.text(), s.needs(), s.timerSeconds(), s.timerLabel(), s.safety(), s.loopVideoUrl(), url));
        r.setSteps(steps);
        recipes.save(r);
    }

    @Test @Order(8)
    void 바뀐_것만_고치고_빠진_것은_숨기고_마스터가_숨긴_것은_그대로() throws Exception {
        String master = login("master@sotdam.dev");
        long steamId = idOf("KR-MFDS-90004");
        assertThat(ok(call("POST", "/master/recipes/" + steamId + "/hide", master, null)).get("status").asText()).isEqualTo("HIDDEN");
        assertThat(call("POST", "/master/recipes/" + steamId + "/hide", login("user@sotdam.dev"), null).status()).isEqualTo(403);
        assertThat(ids(items("source=PUBLIC", null))).doesNotContain(steamId);

        ObjectNode file = (ObjectNode) Json.MAPPER.readTree(new ClassPathResource("import/test-public-recipes.json").getInputStream());
        ArrayNode list = (ArrayNode) file.get("recipes");
        ArrayNode next = Json.MAPPER.createArrayNode();
        for (JsonNode r : list) {
            String id = r.get("originalId").asText();
            if (id.equals("WD-BASED-test-pancakes")) continue; // 파일에서 빠짐 → 숨김
            ObjectNode copy = (ObjectNode) r.deepCopy();
            if (id.equals("KR-MFDS-90001")) { copy.put("title", "고구마 맛탕"); copy.put("hash", "changed-1"); }
            if (id.equals("KR-MFDS-90004")) { copy.put("officialKcal", 333); copy.put("hash", "changed-2"); }
            next.add(copy);
        }
        file.set("recipes", next);
        Path tmp = Files.createTempFile("v6-public", ".json");
        Files.writeString(tmp, Json.write(file));
        long sweetId = idOf("KR-MFDS-90001");
        var res = importer.run(new FileSystemResource(tmp));
        assertThat(res.created()).isZero();
        assertThat(res.updated()).isEqualTo(2);
        assertThat(res.unchanged()).isEqualTo(2);
        assertThat(res.removed()).isEqualTo(1);
        assertThat(idOf("KR-MFDS-90001")).as("같은 레시피를 고친다(새로 만들지 않음)").isEqualTo(sweetId);
        assertThat(get("/recipes/" + sweetId, null).get("title").asText()).isEqualTo("고구마 맛탕");
        Recipe steam = byOriginal("KR-MFDS-90004");
        assertThat(steam.getOfficialKcal()).isEqualTo(333);
        assertThat(steam.getStatus()).as("마스터가 숨긴 것은 숨긴 채로").isEqualTo("HIDDEN");
        assertThat(byOriginal("WD-BASED-test-pancakes").getStatus()).isEqualTo("HIDDEN");
        assertThat(call("GET", "/recipes/" + idOf("WD-BASED-test-pancakes"), null, null).status()).isEqualTo(404);
        // 다시 보이기
        assertThat(ok(call("POST", "/master/recipes/" + steamId + "/unhide", master, null)).get("status").asText()).isEqualTo("PUBLISHED");
        assertThat(ids(items("cookingMethod=STEAM", null))).containsExactly(steamId);
        // 같은 파일로 또 돌리면 아무것도 바뀌지 않는다
        var again = importer.run(new FileSystemResource(tmp));
        assertThat(again.created() + again.updated() + again.removed()).isZero();
        assertThat(again.unchanged()).isEqualTo(4);
        Files.deleteIfExists(tmp);
    }
}
