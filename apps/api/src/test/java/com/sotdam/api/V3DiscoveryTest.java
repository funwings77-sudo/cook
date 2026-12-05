package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;

/** v3 B1: 재료 사전·레시피 자동 계산·검색 확장·랭킹·제철·가이드·가격 비교·영양 분석 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v3discovery;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.storage.dir=target/test-uploads-b1"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class V3DiscoveryTest {
    @LocalServerPort int port;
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

    JsonNode get(String path) throws Exception { return get(path, null); }

    JsonNode get(String path, String token) throws Exception {
        Res r = call("GET", path, token, null);
        assertThat(r.status()).as(path).isEqualTo(200);
        return r.body();
    }

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText();
    }

    static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    static List<String> texts(JsonNode arr) {
        List<String> out = new ArrayList<>();
        if (arr != null) arr.forEach(n -> out.add(n.asText()));
        return out;
    }

    static List<String> slugs(JsonNode page) {
        List<String> out = new ArrayList<>();
        (page.has("items") ? page.get("items") : page).forEach(n -> out.add(n.get("slug").asText()));
        return out;
    }

    @Test @Order(1)
    void derivedFieldsComputedForSeededRecipes() throws Exception {
        JsonNode white = get("/recipes/white-kimchi");
        assertThat(texts(white.get("allergens"))).isEmpty();
        assertThat(texts(white.get("diets"))).contains("VEGAN", "VEGETARIAN", "GLUTEN_FREE", "DAIRY_FREE");
        assertThat(white.get("costPerServingKrw").asInt()).isPositive();
        assertThat(white.get("course").asText()).isEqualTo("SIDE");
        assertThat(white.get("nutritionAuto").asBoolean()).isTrue();
        assertThat(white.get("nutrition").get("source").asText()).contains("자동 계산");
        assertThat(white.get("perServing").get("kcal").asInt()).isPositive();
        assertThat(white.get("ingredients").get(0).get("ingredientSlug").asText()).isEqualTo("napa-cabbage");
        assertThat(white.get("ingredients").get(1).get("ingredientSlug").asText()).isEqualTo("sea-salt"); // 굵은 소금

        JsonNode kfr = get("/recipes/kimchi-fried-rice");
        assertThat(texts(kfr.get("allergens"))).contains("EGG", "SHRIMP");
        assertThat(texts(kfr.get("diets"))).doesNotContain("VEGAN");
        assertThat(kfr.get("course").asText()).isEqualTo("RICE");
        assertThat(kfr.get("nutritionAuto").asBoolean()).isFalse(); // 크리에이터가 적은 영양은 그대로
        assertThat(kfr.get("nutrition").get("kcal").asInt()).isEqualTo(620);

        JsonNode stew = get("/recipes/doenjang-stew");
        assertThat(texts(stew.get("allergens"))).containsExactly("SOY");
        assertThat(texts(stew.get("diets"))).contains("VEGAN");
        assertThat(stew.get("course").asText()).isEqualTo("SOUP");

        JsonNode carbonara = get("/recipes?q=" + enc("카르보나라"));
        JsonNode card = carbonara.get("items").get(0);
        assertThat(texts(card.get("allergens"))).contains("EGG", "MILK", "WHEAT", "PORK");
        assertThat(card.get("course").asText()).isEqualTo("NOODLE");

        // 스튜디오에서 만든 레시피도 저장할 때 바로 계산된다(course는 크리에이터가 고를 수 있음)
        String creator = login("creator@sotdam.dev");
        Res created = call("POST", "/studio/recipes", creator, Map.of("title", "두부 간장 조림", "servings", 2, "course", "side",
                "ingredients", List.of(Map.of("name", "두부", "household", "1모"), Map.of("name", "진간장", "household", "2큰술"),
                        Map.of("name", "다진 마늘", "household", "1작은술")),
                "steps", List.of(Map.of("order", 1, "text", "두부를 썰어 간장에 졸여요."))));
        assertThat(created.status()).isEqualTo(200);
        JsonNode d = created.body();
        assertThat(d.get("ingredients").get(0).get("ingredientSlug").asText()).isEqualTo("tofu");
        assertThat(d.get("ingredients").get(1).get("ingredientSlug").asText()).isEqualTo("soy-sauce");
        assertThat(texts(d.get("allergens"))).containsExactly("SOY", "WHEAT");
        assertThat(d.get("course").asText()).isEqualTo("SIDE");
        assertThat(d.get("nutritionAuto").asBoolean()).isTrue();
        assertThat(d.get("costPerServingKrw").asInt()).isPositive();
        assertThat(call("POST", "/studio/recipes", creator, Map.of("title", "x", "course", "PIZZA")).status()).isEqualTo(422);
    }

    @Test @Order(2)
    void searchFilters() throws Exception {
        List<String> noEgg = slugs(get("/recipes?size=50&allergenFree=EGG"));
        assertThat(noEgg).contains("doenjang-stew", "white-kimchi").doesNotContain("kimchi-fried-rice", "soft-butter-omelette");

        List<String> noEggMilk = slugs(get("/recipes?size=50&allergenFree=EGG,MILK"));
        assertThat(noEggMilk).doesNotContain("salt-butter-roll");

        List<String> noTofu = slugs(get("/recipes?size=50&exclude=" + enc("두부")));
        assertThat(noTofu).doesNotContain("doenjang-stew").contains("kimchi-fried-rice");
        assertThat(slugs(get("/recipes?size=50&exclude=tofu"))).doesNotContain("doenjang-stew"); // 다국어로 빼기

        List<String> vegan = slugs(get("/recipes?size=50&diets=VEGAN"));
        assertThat(vegan).contains("doenjang-stew", "white-kimchi").doesNotContain("kimchi-fried-rice", "chicken-egg-rice-bowl");

        int cost = get("/recipes/doenjang-stew").get("costPerServingKrw").asInt();
        assertThat(slugs(get("/recipes?size=50&maxCostKrw=" + cost))).contains("doenjang-stew");
        assertThat(get("/recipes?maxCostKrw=1").get("total").asLong()).isZero();

        assertThat(slugs(get("/recipes?size=50&course=SOUP"))).containsExactly("doenjang-stew");

        JsonNode four = get("/recipes?q=" + enc("된장") + "&servings=4");
        JsonNode c = four.get("items").get(0);
        assertThat(c.get("costTotalKrw").asInt()).isEqualTo(c.get("costPerServingKrw").asInt() * 4);
        // 기존 동작 유지: 오타 검색은 0건, 초성 검색 1건
        assertThat(get("/recipes?q=" + enc("김치볶은밥")).get("total").asLong()).isZero();
        assertThat(get("/recipes?q=" + enc("ㄱㅊㅂㅇㅂ")).get("total").asLong()).isEqualTo(1);
    }

    @Test @Order(3)
    void multilingualAliasSearch() throws Exception {
        assertThat(slugs(get("/recipes?q=tofu"))).contains("doenjang-stew");
        assertThat(slugs(get("/recipes?q=" + enc("豆腐")))).contains("doenjang-stew");
        assertThat(slugs(get("/recipes?q=" + enc("đậu phụ")))).contains("doenjang-stew");

        JsonNode found = get("/ingredients?q=tofu");
        assertThat(found.get(0).get("slug").asText()).isEqualTo("tofu");
        JsonNode tofu = get("/ingredients/" + enc("두부"));
        assertThat(tofu.get("slug").asText()).isEqualTo("tofu");
        assertThat(texts(tofu.get("aliases").get("ja"))).contains("豆腐");
        assertThat(texts(tofu.get("allergens"))).containsExactly("SOY");
        assertThat(tofu.get("prep").size()).isPositive();
        assertThat(tofu.get("per100g").get("kcal").asDouble()).isPositive();
        assertThat(call("GET", "/ingredients/no-such-thing-xyz", null, null).status()).isEqualTo(404);
        assertThat(get("/ingredients?size=500").size()).isEqualTo(100); // 공개 목록은 100개까지
        assertThat(get("/master/ingredients", login("master@sotdam.dev")).size()).isGreaterThanOrEqualTo(120);
    }

    @Test @Order(4)
    void rankingWithDelta() throws Exception {
        long stewId = get("/recipes/doenjang-stew").get("id").asLong();
        for (String email : List.of("user@sotdam.dev", "free@sotdam.dev", "master@sotdam.dev"))
            assertThat(call("POST", "/recipes/" + stewId + "/save", login(email), null).status()).isEqualTo(204);
        JsonNode week = get("/recipes/ranking?period=WEEK&size=5");
        assertThat(week.size()).isPositive();
        assertThat(week.get(0).get("rank").asInt()).isEqualTo(1);
        assertThat(week.get(0).get("recipe").get("slug").asText()).isEqualTo("doenjang-stew");
        assertThat(week.get(0).get("delta")).isNull(); // 지난주엔 없었으니 새로 진입(null → 필드 생략)
        assertThat(get("/recipes/ranking?period=MONTH&category=COOKING").get(0).get("recipe").get("category").asText()).isEqualTo("COOKING");
        assertThat(get("/recipes/ranking?category=BAKING").toString()).doesNotContain("doenjang-stew");
    }

    @Test @Order(5)
    void seasonalFeedAndHome() throws Exception {
        JsonNode dec = get("/seasonal?month=12");
        assertThat(dec.get("month").asInt()).isEqualTo(12);
        List<String> terms = new ArrayList<>();
        dec.get("solarTerms").forEach(t -> terms.add(t.get("name").asText()));
        assertThat(terms).containsExactly("대설", "동지");
        String dongji = dec.get("solarTerms").get(1).get("date").asText();
        assertThat(dongji).startsWith(LocalDate.now().getYear() + "-12-2");
        assertThat(dec.get("solarTerms").get(1).get("foods").toString()).contains("팥죽");
        List<String> ing = new ArrayList<>();
        dec.get("ingredients").forEach(i -> ing.add(i.get("slug").asText()));
        assertThat(ing).contains("napa-cabbage", "radish", "oyster");
        assertThat(slugs(dec.get("recipes"))).contains("white-kimchi");
        assertThat(slugs(dec.get("guides"))).contains("kimchi-salinity");
        assertThat(get("/seasonal?month=6").get("solarTerms").toString()).contains("하지");
        assertThat(call("GET", "/seasonal?month=13", null, null).status()).isEqualTo(422);

        JsonNode home = get("/home");
        assertThat(home.get("seasonal").get("month").asInt()).isBetween(1, 12);
        assertThat(home.get("seasonal").get("solarTerm").get("name").asText()).isNotBlank();
        assertThat(home.get("ranking").size()).isBetween(1, 5);
        assertThat(home.get("recommended").size()).isPositive();
    }

    @Test @Order(6)
    void guidesPublicAdultAndMaster() throws Exception {
        JsonNode anon = get("/guides");
        assertThat(anon.size()).isGreaterThanOrEqualTo(11);
        assertThat(anon.toString()).doesNotContain("FOLK_DRINK");
        String adult = login("user@sotdam.dev");
        JsonNode folk = get("/guides?type=FOLK_DRINK", adult);
        assertThat(folk.size()).isGreaterThanOrEqualTo(7); // v4(S2) 민속주 아카이브 확장 가이드가 더해짐
        assertThat(get("/guides", adult).size()).isGreaterThanOrEqualTo(16);
        assertThat(get("/guides?q=" + enc("누룩")).toString()).contains("handling-nuruk");

        assertThat(call("GET", "/guides/makgeolli", null, null).body().get("code").asText()).isEqualTo("ADULT_REQUIRED");
        JsonNode mk = get("/guides/makgeolli", adult);
        assertThat(mk.get("sections").size()).isGreaterThanOrEqualTo(3);
        assertThat(mk.toString()).contains("주류 제조면허");
        assertThat(slugs(mk.get("relatedRecipes"))).contains("home-makgeolli");
        JsonNode safety = get("/guides/why-no-home-distilling");
        assertThat(safety.get("type").asText()).isEqualTo("SAFETY");
        JsonNode knife = get("/guides/knife-basics");
        assertThat(slugs(knife.get("relatedRecipes"))).contains("doenjang-stew");
        assertThat(knife.get("relatedRecipeIds")).isNull();

        String master = login("master@sotdam.dev");
        assertThat(call("GET", "/master/guides", adult, null).status()).isEqualTo(403);
        JsonNode all = get("/master/guides", master);
        assertThat(all.size()).isGreaterThanOrEqualTo(16);
        long stewId = get("/recipes/doenjang-stew").get("id").asLong();
        var input = Map.of("slug", "test-blanching", "type", "INGREDIENT_PREP", "title", "채소 데치기", "summary", "끓는 소금물에 짧게 데쳐요.",
                "minutes", 3, "tags", List.of("시금치"), "status", "PUBLISHED", "relatedRecipeIds", List.of(stewId),
                "sections", List.of(Map.of("heading", "소금물", "text", "물 1L에 소금 1큰술을 넣고 팔팔 끓여요.")));
        Res saved = call("PUT", "/master/guides/test-blanching", master, input);
        assertThat(saved.status()).isEqualTo(200);
        assertThat(saved.body().get("relatedRecipeIds").get(0).asLong()).isEqualTo(stewId);
        assertThat(get("/guides/test-blanching").get("title").asText()).isEqualTo("채소 데치기");
        assertThat(call("PUT", "/master/guides/test-blanching", adult, input).status()).isEqualTo(403);
        assertThat(call("PUT", "/master/guides/bad-guide", master, Map.of("type", "TECHNIQUE", "title", "x", "summary", "y",
                "sections", List.of(Map.of("heading", "a", "text", "백선피를 넣어요"))) ).status()).isEqualTo(422);
        assertThat(call("DELETE", "/master/guides/test-blanching", master, null).status()).isEqualTo(204);
        assertThat(call("GET", "/guides/test-blanching", null, null).status()).isEqualTo(404);
    }

    @Test @Order(7)
    void priceCompareAndProductInfo() throws Exception {
        JsonNode cmp = get("/ingredients/nuruk/products");
        assertThat(cmp.get("ingredient").get("slug").asText()).isEqualTo("nuruk");
        JsonNode ps = cmp.get("products");
        assertThat(ps.size()).isGreaterThanOrEqualTo(3);
        long prev = 0;
        java.util.Set<Long> sellers = new java.util.HashSet<>();
        for (JsonNode p : ps) {
            long unit = p.get("unitPricePer100gKrw").asLong();
            assertThat(unit).isGreaterThanOrEqualTo(prev);
            prev = unit;
            sellers.add(p.get("seller").get("id").asLong());
            assertThat(p.get("ingredientSlug").asText()).isEqualTo("nuruk");
        }
        assertThat(sellers).hasSizeGreaterThanOrEqualTo(2);
        assertThat(ps.get(0).get("title").asText()).isEqualTo("우리밀 막누룩 1kg");
        assertThat(ps.get(0).get("unitPricePer100gKrw").asLong()).isEqualTo(1500);
        // 상품 목록에도 v3 필드가 실린다
        assertThat(get("/products").toString()).contains("unitPricePer100gKrw", "ingredientsText");

        String biz = login("business@sotdam.dev");
        long setId = -1;
        for (JsonNode p : get("/studio/products", biz)) if (p.get("title").asText().startsWith("면보")) setId = p.get("id").asLong();
        Res upd = call("PUT", "/studio/products/" + setId + "/info", biz, Map.of("netGrams", 800, "allergens", List.of(),
                "ingredientsText", "면 100%", "nutrition", Map.of("kcal", 0, "carbs", 0, "protein", 0, "fat", 0, "sodiumMg", 0)));
        assertThat(upd.status()).isEqualTo(200);
        assertThat(upd.body().get("netGrams").asInt()).isEqualTo(800);
        assertThat(upd.body().get("unitPricePer100gKrw").asLong()).isEqualTo(3000); // 24,000원 / 800g
        assertThat(upd.body().get("nutrition").get("per").asText()).isEqualTo("100g");
        assertThat(call("PUT", "/studio/products/" + setId + "/info", login("creator@sotdam.dev"), Map.of("netGrams", 1)).status()).isEqualTo(404);
        assertThat(call("PUT", "/studio/products/" + setId + "/info", biz, Map.of("ingredientSlug", "unobtainium")).status()).isEqualTo(422);
        assertThat(call("PUT", "/studio/products/" + setId + "/info", biz, Map.of("allergens", List.of("GLUTEN"))).status()).isEqualTo(422);
    }

    @Test @Order(8)
    void analyzeNutrition() throws Exception {
        Res r = call("POST", "/ingredients/analyze", null, Map.of("servings", 2, "lines", List.of(
                Map.of("name", "다진 마늘", "household", "1큰술"),
                Map.of("name", "두부", "grams", 300),
                Map.of("name", "대파 흰 부분", "household", "1대"),
                Map.of("name", "우유", "household", "1컵"),
                Map.of("name", "알 수 없는 재료 zz"))));
        assertThat(r.status()).isEqualTo(200);
        JsonNode a = r.body();
        assertThat(a.get("lines").get(0).get("matched").asText()).isEqualTo("garlic");
        assertThat(a.get("lines").get(0).get("grams").asDouble()).isEqualTo(10.0);
        assertThat(a.get("lines").get(2).get("matched").asText()).isEqualTo("green-onion");
        assertThat(a.get("lines").get(3).get("grams").asDouble()).isEqualTo(206.0);
        assertThat(texts(a.get("unmatched"))).containsExactly("알 수 없는 재료 zz");
        assertThat(texts(a.get("allergens"))).containsExactly("MILK", "SOY");
        assertThat(texts(a.get("diets"))).isEmpty(); // 모르는 재료가 있으면 식단을 장담하지 않는다
        double kcal = a.get("totals").get("kcal").asDouble();
        assertThat(kcal).isGreaterThan(300);
        assertThat(a.get("perServing").get("kcal").asDouble()).isCloseTo(kcal / 2, org.assertj.core.data.Offset.offset(1.0));
        assertThat(a.get("source").asText()).contains("USDA");
    }

    @Test @Order(9)
    void masterIngredientEditorRecomputesRecipes() throws Exception {
        String master = login("master@sotdam.dev");
        assertThat(call("GET", "/master/ingredients", login("free@sotdam.dev"), null).status()).isEqualTo(403);
        JsonNode list = get("/master/ingredients?q=" + enc("두부"), master);
        JsonNode tofu = list.get(0);
        assertThat(tofu.get("slug").asText()).isEqualTo("tofu");
        int before = get("/recipes/doenjang-stew").get("costPerServingKrw").asInt();

        @SuppressWarnings("unchecked")
        Map<String, Object> body = Json.MAPPER.convertValue(tofu, Map.class);
        body.put("pricePer100gKrw", tofu.get("pricePer100gKrw").asInt() + 2000);
        Res saved = call("PUT", "/master/ingredients/tofu", master, body);
        assertThat(saved.status()).isEqualTo(200);
        int after = get("/recipes/doenjang-stew").get("costPerServingKrw").asInt();
        assertThat(after).isGreaterThan(before); // 두부 150g ÷ 2인분 → 1인분 약 1,500원 더

        body.put("group", "NOT_A_GROUP");
        assertThat(call("PUT", "/master/ingredients/tofu", master, body).status()).isEqualTo(422);
    }

    @Test @Order(10)
    void malformedRequestsAre400Not500() throws Exception {
        String token = login("business@sotdam.dev");
        // UTF-8이 아닌 바이트(CP949 '공')가 섞인 본문
        var raw = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/studio/jobs"))
                .header("Content-Type", "application/json").header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.ofByteArray(new byte[]{'{', '"', 't', 'i', 't', 'l', 'e', '"', ':', '"', (byte) 0xb0, (byte) 0xf8, '"', '}'})).build();
        HttpResponse<String> r = http.send(raw, HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).isEqualTo(400);
        assertThat(Json.MAPPER.readTree(r.body()).get("code").asText()).isEqualTo("BAD_REQUEST");

        var broken = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/studio/jobs"))
                .header("Content-Type", "application/json").header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.ofString("{not json")).build();
        assertThat(http.send(broken, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(400);

        assertThat(call("GET", "/recipes?page=abc", null, null).status()).isEqualTo(400);
    }

    @Test @Order(11)
    void seedPhotosAreAttachedAndCredited() throws Exception {
        JsonNode credits = get("/credits/images");
        assertThat(credits.size()).isEqualTo(38); // 레시피·클래스·가이드 29 + 마켓 상품 9
        for (JsonNode c : credits) {
            assertThat(c.get("author").asText()).isNotBlank();
            assertThat(c.get("license").asText()).isNotBlank();
            assertThat(c.get("sourceUrl").asText()).startsWith("https://commons.wikimedia.org/");
        }
        String cover = get("/recipes/doenjang-stew").get("coverUrl").asText();
        assertThat(cover).endsWith("/seed/recipe-doenjang-stew.jpg");
        var img = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/seed/recipe-doenjang-stew.jpg")).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(img.statusCode()).isEqualTo(200);
        assertThat(img.headers().firstValue("Content-Type").orElse("")).startsWith("image/jpeg");
        assertThat(get("/guides/makgeolli", login("user@sotdam.dev")).get("coverUrl").asText()).endsWith("/seed/guide-makgeolli.jpg");
        boolean scraper = false;
        for (JsonNode p : get("/products")) {
            if ("스테인리스 반죽 스크래퍼".equals(p.get("title").asText())) {
                scraper = true;
                assertThat(p.get("imageUrl").asText()).endsWith("/seed/product-bench-scraper.jpg");
            }
        }
        assertThat(scraper).isTrue();
    }
}
