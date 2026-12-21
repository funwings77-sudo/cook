package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.brew.InventoryController;
import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/** v4 S2 발효·양조: 페어링·재고·스타일 가이드·시음 기록·양조 레시피 라이브러리·측정 기기·민속주 아카이브·제철 음료 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v4brew;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.storage.dir=target-s2/test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class V4BrewTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired InventoryController inventory;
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
        assertThat(r.status()).as(String.valueOf(r.body())).isBetween(200, 299);
        return r.body();
    }

    void fails(Res r, int status, String code) {
        assertThat(r.status()).as(String.valueOf(r.body())).isEqualTo(status);
        if (code != null) assertThat(r.body().get("code").asText()).isEqualTo(code);
    }

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText();
    }

    /** 새 사용자(무료 플랜). adult=true면 성인 확인까지 */
    String signup(String name, boolean adult) throws Exception {
        String email = name + "-" + UUID.randomUUID().toString().substring(0, 8) + "@test.dev";
        String t = ok(call("POST", "/auth/signup", null, Map.of("email", email, "password", "sotdam1234!", "displayName", name, "over14", true))).get("accessToken").asText();
        if (adult) ok(call("POST", "/me/adult-verification", t, Map.of("birthDate", "1990-01-01", "name", name)));
        return t;
    }

    long recipeId(String slug, String token) throws Exception { return ok(call("GET", "/recipes/" + slug, token, null)).get("id").asLong(); }

    JsonNode upload(String token, String purpose) throws Exception {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 'I', 'H', 'D', 'R', 0, 0, 0, 1};
        String boundary = "----sotdam" + UUID.randomUUID();
        var out = new ByteArrayOutputStream();
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"purpose\"\r\n\r\n" + purpose + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.png\"\r\nContent-Type: image/png\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(png);
        out.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/uploads"))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary).header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray())).build();
        HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return Json.MAPPER.readTree(r.body());
    }

    List<String> notificationTypes(String token) throws Exception {
        List<String> out = new ArrayList<>();
        for (JsonNode n : ok(call("GET", "/me/notifications", token, null)).get("items")) out.add(n.get("type").asText());
        return out;
    }

    static List<String> texts(JsonNode arr, String field) {
        List<String> out = new ArrayList<>();
        for (JsonNode n : arr) out.add(n.get(field).asText());
        return out;
    }

    static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    // ───────── B3 스타일 가이드 ─────────

    @Test @Order(1)
    void 스타일_가이드_공개_조회는_공용_JSON과_같다() throws Exception {
        JsonNode all = ok(call("GET", "/ferment-styles", null, null));
        JsonNode file;
        try (InputStream in = getClass().getResourceAsStream("/seed/ferment-styles.json")) {
            file = Json.MAPPER.readTree(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
        assertThat(all.size()).isEqualTo(file.size()).isGreaterThanOrEqualTo(15);
        for (int i = 0; i < file.size(); i++) {
            assertThat(all.get(i).get("code").asText()).isEqualTo(file.get(i).get("code").asText());
            for (String k : List.of("og", "fg", "abv"))
                assertThat(all.get(i).get(k).get(0).asDouble()).isEqualTo(file.get(i).get(k).get(0).asDouble());
            assertThat(all.get(i).get("description").asText()).contains("솥담 자체 기준");
        }
        JsonNode beer = ok(call("GET", "/ferment-styles?kind=BEER", null, null));
        assertThat(beer.size()).isGreaterThanOrEqualTo(4);
        assertThat(texts(beer, "kind")).containsOnly("BEER");
        assertThat(texts(beer, "code")).contains("PALE_ALE", "STOUT", "LAGER_LIGHT");
        assertThat(texts(ok(call("GET", "/ferment-styles?kind=KIMCHI", null, null)), "code")).contains("KIMCHI_NAPA");
    }

    @Test @Order(2)
    void 배치_스타일_지정과_범위_비교() throws Exception {
        String a = signup("brewer", true);
        JsonNode batch = ok(call("POST", "/me/batches", a, Map.of("name", "첫 페일 에일", "kind", "BEER", "og", 1.050)));
        long id = batch.get("id").asLong();
        assertThat(batch.get("deviceConnected").asBoolean()).isFalse();

        JsonNode s = ok(call("PUT", "/me/batches/" + id + "/style", a, Map.of("style", "PALE_ALE")));
        assertThat(s.get("style").asText()).isEqualTo("PALE_ALE");
        assertThat(s.get("styleCheck").get("og").asText()).isEqualTo("IN");
        assertThat(s.get("styleCheck").has("fg")).as("발효 중에는 FG를 비교하지 않음").isFalse();

        fails(call("PUT", "/me/batches/" + id + "/style", a, Map.of("style", "MAKGEOLLI_SAENG")), 422, "VALIDATION");
        fails(call("PUT", "/me/batches/" + id + "/style", a, Map.of("style", "NOPE")), 422, "VALIDATION");
        fails(call("PUT", "/me/batches/" + id + "/style", signup("other", true), Map.of("style", "PALE_ALE")), 404, "NOT_FOUND");

        ok(call("POST", "/me/batches/" + id + "/logs", a, Map.of("gravity", 1.020)));
        JsonNode done = ok(call("POST", "/me/batches/" + id + "/finish", a, Map.of("rating", 4)));
        assertThat(done.get("styleCheck").get("og").asText()).isEqualTo("IN");
        assertThat(done.get("styleCheck").get("fg").asText()).isEqualTo("HIGH"); // 1.020 > 1.014
        assertThat(done.get("styleCheck").get("abv").asText()).isEqualTo("LOW"); // 3.9% < 4.5%

        Map<String, Object> clear = new java.util.HashMap<>();
        clear.put("style", null);
        JsonNode cleared = ok(call("PUT", "/me/batches/" + id + "/style", a, clear));
        assertThat(cleared.has("style")).isFalse();
        assertThat(cleared.has("styleCheck")).isFalse();
    }

    // ───────── B1 페어링 ─────────

    @Test @Order(3)
    void 레시피_맛_태그와_페어링_미성년은_무알코올만() throws Exception {
        long kimchi = recipeId("kimchi-fried-rice", null);
        JsonNode card = null;
        for (JsonNode c : ok(call("GET", "/recipes?q=" + enc("김치볶음밥"), null, null)).get("items"))
            if (c.get("id").asLong() == kimchi) card = c;
        assertThat(card).isNotNull();
        List<String> cardFlavors = new ArrayList<>();
        card.get("flavors").forEach(f -> cardFlavors.add(f.asText()));
        assertThat(cardFlavors).contains("SPICY", "SALTY", "OILY");
        JsonNode white = ok(call("GET", "/recipes/white-kimchi", null, null));
        List<String> whiteFlavors = new ArrayList<>();
        white.get("flavors").forEach(f -> whiteFlavors.add(f.asText()));
        assertThat(whiteFlavors).doesNotContain("SPICY");

        // 비로그인: 무알코올만, 술 상품 없음
        JsonNode anon = ok(call("GET", "/recipes/" + kimchi + "/pairings", null, null));
        List<String> flavors = new ArrayList<>();
        anon.get("flavors").forEach(f -> flavors.add(f.asText()));
        assertThat(flavors).containsAll(cardFlavors);
        assertThat(anon.get("drinks").size()).isBetween(1, 6);
        int prev = 101;
        for (JsonNode p : anon.get("drinks")) {
            assertThat(p.get("drink").get("alcoholic").asBoolean()).isFalse();
            assertThat(p.get("score").asInt()).isBetween(1, 100).isLessThanOrEqualTo(prev);
            assertThat(p.get("reason").asText()).contains("어울려요");
            prev = p.get("score").asInt();
        }
        for (JsonNode p : anon.get("products")) assertThat(p.get("category").asText()).isNotEqualTo("TRADITIONAL_LIQUOR");

        // 로그인했지만 성인 인증 안 한 사용자도 무알코올만
        String free = login("free@sotdam.dev");
        for (JsonNode p : ok(call("GET", "/recipes/" + kimchi + "/pairings", free, null)).get("drinks"))
            assertThat(p.get("drink").get("alcoholic").asBoolean()).isFalse();

        // 성인: 술 포함 + 전통주 상품
        String adult = login("user@sotdam.dev");
        JsonNode grown = ok(call("GET", "/recipes/" + kimchi + "/pairings", adult, null));
        List<String> slugs = new ArrayList<>();
        grown.get("drinks").forEach(p -> slugs.add(p.get("drink").get("slug").asText()));
        assertThat(slugs).contains("makgeolli");
        assertThat(texts(grown.get("products"), "category")).contains("TRADITIONAL_LIQUOR");

        // 음료 목록
        JsonNode drinksAnon = ok(call("GET", "/drinks", null, null));
        assertThat(texts(drinksAnon, "slug")).contains("sikhye", "barley-tea", "omija-tea").doesNotContain("makgeolli", "lager");
        for (JsonNode d : drinksAnon) assertThat(d.get("alcoholic").asBoolean()).isFalse();
        assertThat(texts(ok(call("GET", "/drinks", adult, null)), "slug")).contains("makgeolli", "dongdongju", "yakju", "ihwaju", "sikhye");

        fails(call("GET", "/drinks/makgeolli/pairings", null, null), 403, "ADULT_REQUIRED");
        fails(call("GET", "/drinks/makgeolli/pairings", free, null), 403, "ADULT_REQUIRED");
        JsonNode mk = ok(call("GET", "/drinks/makgeolli/pairings", adult, null));
        assertThat(texts(mk.get("recipes"), "slug")).contains("kimchi-fried-rice");
        JsonNode sik = ok(call("GET", "/drinks/sikhye/pairings", null, null));
        assertThat(sik.get("drink").get("name").asText()).isEqualTo("식혜");
        for (JsonNode r : sik.get("recipes")) assertThat(r.get("adultOnly").asBoolean()).isFalse();
        fails(call("GET", "/drinks/nope/pairings", null, null), 404, "NOT_FOUND");

        // 술 빚기 레시피의 페어링은 성인만
        long makgeolliRecipe = recipeId("home-makgeolli", adult);
        fails(call("GET", "/recipes/" + makgeolliRecipe + "/pairings", null, null), 403, "ADULT_REQUIRED");
    }

    // ───────── B2 재고 ─────────

    @Test @Order(4)
    void 재고_레시피만큼_빼기_단위_변환_부족_알림() throws Exception {
        String u = signup("pantry", false);
        long recipe = recipeId("kimchi-fried-rice", u); // 2인분: 밥 420g · 김치 150g · 달걀 100g · 대파 30g · 식용유 12g · 참기름 4g
        JsonNode kimchi = ok(call("POST", "/me/inventory", u, Map.of("name", "김치", "category", "FERMENTING", "qty", 0.2, "unit", "kg", "lowAt", 0.1)));
        assertThat(kimchi.get("ingredientSlug").asText()).isEqualTo("kimchi");
        assertThat(kimchi.get("low").asBoolean()).isFalse();
        JsonNode rice = ok(call("POST", "/me/inventory", u, Map.of("name", "밥", "qty", 300, "unit", "g")));
        JsonNode oil = ok(call("POST", "/me/inventory", u, Map.of("name", "식용유", "qty", 1, "unit", "L")));
        assertThat(rice.get("category").asText()).isEqualTo("GENERAL");

        fails(call("POST", "/me/inventory", u, Map.of("name", "보리", "qty", 1, "unit", "lb")), 422, "VALIDATION");
        fails(call("POST", "/me/inventory", u, Map.of("name", "보리", "qty", -1, "unit", "g")), 422, "VALIDATION");
        fails(call("POST", "/me/inventory", u, Map.of("name", "보리", "qty", 1, "unit", "g", "category", "TOYS")), 422, "VALIDATION");

        // 미리 보기(dryRun)는 빼지 않는다
        JsonNode dry = ok(call("POST", "/me/inventory/use-recipe", u, Map.of("recipeId", recipe, "dryRun", true)));
        Map<String, Double> used = new java.util.HashMap<>();
        for (JsonNode x : dry.get("used")) used.put(x.get("name").asText(), x.get("qty").asDouble());
        assertThat(used).containsEntry("김치", 0.15).containsEntry("밥", 300.0).containsEntry("식용유", 0.01);
        Map<String, Double> missing = new java.util.HashMap<>();
        for (JsonNode x : dry.get("missing")) missing.put(x.get("name").asText(), x.get("needG").asDouble());
        assertThat(missing).containsEntry("밥", 120.0).containsEntry("달걀", 100.0).containsKey("대파").containsKey("참기름");
        assertThat(ok(call("GET", "/me/inventory?category=FERMENTING", u, null)).get(0).get("qty").asDouble()).as("dryRun 뒤 그대로").isEqualTo(0.2);
        assertThat(notificationTypes(u)).doesNotContain("INVENTORY_LOW");

        // 실제로 빼기 → 김치 0.05kg(알림 기준 0.1kg 아래) → 부족 알림 한 번
        ok(call("POST", "/me/inventory/use-recipe", u, Map.of("recipeId", recipe)));
        JsonNode list = ok(call("GET", "/me/inventory", u, null));
        Map<String, JsonNode> byName = new java.util.HashMap<>();
        list.forEach(i -> byName.put(i.get("name").asText(), i));
        assertThat(byName.get("김치").get("qty").asDouble()).isEqualTo(0.05);
        assertThat(byName.get("김치").get("low").asBoolean()).isTrue();
        assertThat(byName.get("밥").get("qty").asDouble()).isEqualTo(0.0);
        assertThat(byName.get("식용유").get("qty").asDouble()).isEqualTo(0.99);
        assertThat(notificationTypes(u).stream().filter("INVENTORY_LOW"::equals).count()).isEqualTo(1);

        long kid = kimchi.get("id").asLong();
        ok(call("POST", "/me/inventory/" + kid + "/adjust", u, Map.of("delta", 0.01)));
        assertThat(notificationTypes(u).stream().filter("INVENTORY_LOW"::equals).count()).as("계속 부족하면 다시 알리지 않음").isEqualTo(1);
        JsonNode refilled = ok(call("POST", "/me/inventory/" + kid + "/adjust", u, Map.of("delta", 0.5, "reason", "새로 담금")));
        assertThat(refilled.get("low").asBoolean()).isFalse();
        ok(call("POST", "/me/inventory/" + kid + "/adjust", u, Map.of("delta", -0.5)));
        assertThat(notificationTypes(u).stream().filter("INVENTORY_LOW"::equals).count()).as("다시 기준 아래로 내려가면 또 알림").isEqualTo(2);
        fails(call("POST", "/me/inventory/" + kid + "/adjust", u, Map.of("delta", -5)), 422, "VALIDATION");

        // 인원 조절: 1인분이면 절반
        ok(call("PUT", "/me/inventory/" + rice.get("id").asLong(), u, Map.of("name", "밥", "qty", 1, "unit", "kg", "category", "GENERAL")));
        JsonNode half = ok(call("POST", "/me/inventory/use-recipe", u, Map.of("recipeId", recipe, "servings", 1, "dryRun", true)));
        for (JsonNode x : half.get("used")) if (x.get("name").asText().equals("밥")) assertThat(x.get("qty").asDouble()).isEqualTo(0.21);

        // 다른 사람 재고는 없음
        String other = signup("other", false);
        fails(call("PUT", "/me/inventory/" + kid, other, Map.of("name", "김치", "qty", 1, "unit", "kg")), 404, "NOT_FOUND");
        fails(call("DELETE", "/me/inventory/" + kid, other, null), 404, "NOT_FOUND");
        assertThat(ok(call("GET", "/me/inventory?category=FERMENTING", u, null)).size()).isEqualTo(1);

        // 유통기한 7일 안 → 하루 한 번 알림
        String soon = Months.today().plusDays(3).toString();
        JsonNode yeast = ok(call("POST", "/me/inventory", u, Map.of("name", "효모", "category", "BREWING", "qty", 11, "unit", "g", "bestBefore", soon)));
        assertThat(yeast.get("expiringSoon").asBoolean()).isTrue();
        inventory.runExpiry(Months.today());
        assertThat(notificationTypes(u).stream().filter("INVENTORY_EXPIRING"::equals).count()).isEqualTo(1);
        inventory.runExpiry(Months.today());
        assertThat(notificationTypes(u).stream().filter("INVENTORY_EXPIRING"::equals).count()).as("같은 날 두 번 알리지 않음").isEqualTo(1);
        inventory.runExpiry(Months.today().plusDays(1));
        assertThat(notificationTypes(u).stream().filter("INVENTORY_EXPIRING"::equals).count()).as("다음 날 다시").isEqualTo(2);

        assertThat(call("DELETE", "/me/inventory/" + oil.get("id").asLong(), u, null).status()).isEqualTo(204);
        fails(call("GET", "/me/inventory", null, null), 401, null);
    }

    // ───────── B4 시음 기록 ─────────

    @Test @Order(5)
    void 시음_기록_술은_성인만_사진은_서명_URL_통계() throws Exception {
        String minor = login("free@sotdam.dev");
        JsonNode k = ok(call("POST", "/me/tastings", minor, Map.of("name", "엄마 김장 김치", "kind", "KIMCHI", "rating", 5,
                "scores", Map.of("sweet", 1, "sour", 3, "body", 4, "fizz", 1, "aroma", 4), "tastedAt", "2026-11-20")));
        assertThat(k.get("tastedAt").asText()).isEqualTo("2026-11-20");
        fails(call("POST", "/me/tastings", minor, Map.of("name", "동네 막걸리", "kind", "MAKGEOLLI", "rating", 4)), 403, "ADULT_REQUIRED");
        fails(call("GET", "/me/tastings?kind=BEER", minor, null), 403, "ADULT_REQUIRED");

        String a = signup("taster", true);
        String photo = upload(a, "TASTING").get("id").asText();
        JsonNode beer = ok(call("POST", "/me/tastings", a, Map.of("name", "동네 양조장 페일 에일", "kind", "BEER", "maker", "동네 양조장", "abv", 5.2,
                "rating", 4, "scores", Map.of("sweet", 1, "sour", 1, "body", 3, "fizz", 4, "aroma", 5), "notes", "자몽 향", "photoUploadId", photo)));
        assertThat(beer.get("photoUrl").asText()).contains("sig=").contains("exp=");
        ok(call("POST", "/me/tastings", a, Map.of("name", "집 막걸리", "kind", "MAKGEOLLI", "rating", 2, "scores", Map.of("sweet", 3, "sour", 3, "body", 3, "fizz", 2, "aroma", 1))));
        ok(call("POST", "/me/tastings", a, Map.of("name", "백김치", "kind", "KIMCHI", "rating", 5)));

        fails(call("POST", "/me/tastings", a, Map.of("name", "x", "kind", "BEER", "rating", 6)), 422, "VALIDATION");
        fails(call("POST", "/me/tastings", a, Map.of("name", "x", "kind", "SODA", "rating", 3)), 422, "VALIDATION");
        fails(call("POST", "/me/tastings", a, Map.of("name", "x", "kind", "BEER", "rating", 3, "scores", Map.of("sweet", 9, "sour", 0, "body", 0, "fizz", 0, "aroma", 0))), 422, "VALIDATION");
        // 다른 사람이 올린 사진은 못 씀
        fails(call("POST", "/me/tastings", minor, Map.of("name", "x", "kind", "KIMCHI", "rating", 3, "photoUploadId", photo)), 403, null);

        JsonNode page = ok(call("GET", "/me/tastings", a, null));
        assertThat(page.get("total").asLong()).isEqualTo(3);
        assertThat(ok(call("GET", "/me/tastings?kind=BEER", a, null)).get("total").asLong()).isEqualTo(1);
        JsonNode stats = ok(call("GET", "/me/tastings/stats", a, null));
        assertThat(stats.get("total").asLong()).isEqualTo(3);
        assertThat(texts(stats.get("byKind"), "kind")).containsExactlyInAnyOrder("BEER", "MAKGEOLLI", "KIMCHI");
        assertThat(stats.get("topRated").get(0).get("rating").asInt()).isEqualTo(5);
        assertThat(stats.get("avgScores").get("fizz").asDouble()).isEqualTo(2.0); // (4+2+0)/3
        assertThat(ok(call("GET", "/me/tastings/stats", minor, null)).get("total").asLong()).isEqualTo(1);

        long id = beer.get("id").asLong();
        JsonNode upd = ok(call("PUT", "/me/tastings/" + id, a, Map.of("name", "동네 양조장 페일 에일", "kind", "BEER", "rating", 5, "abv", 5.0)));
        assertThat(upd.get("rating").asInt()).isEqualTo(5);
        assertThat(upd.get("photoUrl").asText()).as("사진은 그대로").contains("sig=");
        fails(call("GET", "/me/tastings/" + id, minor, null), 404, "NOT_FOUND");
        assertThat(call("DELETE", "/me/tastings/" + id, a, null).status()).isEqualTo(204);
        fails(call("GET", "/me/tastings/" + id, a, null), 404, "NOT_FOUND");
    }

    // ───────── B5 양조 레시피 라이브러리 ─────────

    @Test @Order(6)
    void 양조_레시피_공유_검색_좋아요_복사() throws Exception {
        String author = signup("author", true);
        long makgeolli = recipeId("home-makgeolli", author);
        JsonNode batch = ok(call("POST", "/me/batches", author, Map.of("name", "봄 막걸리", "recipeId", makgeolli, "kind", "MAKGEOLLI", "og", 1.080)));
        long bid = batch.get("id").asLong();
        ok(call("PUT", "/me/batches/" + bid + "/style", author, Map.of("style", "MAKGEOLLI_WONJU")));
        ok(call("POST", "/me/batches/" + bid + "/logs", author, Map.of("gravity", 1.000)));
        JsonNode shared = ok(call("POST", "/me/batches/" + bid + "/share", author, Map.of("name", "솥뫼 단양주", "summary", "쌀·누룩·물로 일주일 빚는 기본 막걸리", "volumeL", 2.5)));
        long rid = shared.get("id").asLong();
        assertThat(shared.get("kind").asText()).isEqualTo("MAKGEOLLI");
        assertThat(shared.get("style").asText()).isEqualTo("MAKGEOLLI_WONJU");
        assertThat(shared.get("ingredients").size()).isEqualTo(3);
        assertThat(shared.get("timeline").size()).isEqualTo(4);
        assertThat(shared.get("timeline").get(3).get("afterDays").asDouble()).isEqualTo(7.0);
        assertThat(shared.get("abv").asDouble()).isEqualTo(10.5);
        assertThat(shared.get("fromBatchId").asLong()).isEqualTo(bid);
        fails(call("POST", "/me/batches/" + bid + "/share", author, Map.of("name", "", "summary", "x")), 422, "VALIDATION");

        // 미성년: 술 배치 공유 불가, 김치는 가능
        String minor = signup("kid", false);
        long beerBatch = ok(call("POST", "/me/batches", minor, Map.of("name", "맥주 흉내", "kind", "BEER"))).get("id").asLong();
        fails(call("POST", "/me/batches/" + beerBatch + "/share", minor, Map.of("name", "맥주", "summary", "x")), 403, "ADULT_REQUIRED");
        long kimchiBatch = ok(call("POST", "/me/batches", minor, Map.of("name", "백김치 한 통", "kind", "KIMCHI",
                "timeline", List.of(Map.of("afterDays", 0, "text", "통에 담기"), Map.of("afterDays", 1, "text", "냉장고로"))))).get("id").asLong();
        long kimchiRecipe = ok(call("POST", "/me/batches/" + kimchiBatch + "/share", minor, Map.of("name", "아삭 백김치", "summary", "맵지 않은 김치"))).get("id").asLong();

        // 목록: 비로그인·미성년은 술 레시피가 안 보임
        List<Long> anonIds = new ArrayList<>();
        ok(call("GET", "/brew-recipes", null, null)).get("items").forEach(x -> anonIds.add(x.get("id").asLong()));
        assertThat(anonIds).contains(kimchiRecipe).doesNotContain(rid);
        fails(call("GET", "/brew-recipes/" + rid, null, null), 403, "ADULT_REQUIRED");
        fails(call("GET", "/brew-recipes/" + rid, minor, null), 403, "ADULT_REQUIRED");
        String fan = signup("fan", true);
        List<Long> adultIds = new ArrayList<>();
        ok(call("GET", "/brew-recipes", fan, null)).get("items").forEach(x -> adultIds.add(x.get("id").asLong()));
        assertThat(adultIds).contains(rid, kimchiRecipe);
        assertThat(ok(call("GET", "/brew-recipes?kind=MAKGEOLLI&q=" + enc("단양주"), fan, null)).get("total").asLong()).isEqualTo(1);
        assertThat(ok(call("GET", "/brew-recipes?q=" + enc("원주"), fan, null)).get("items").get(0).get("id").asLong()).as("스타일 이름으로도 찾기").isEqualTo(rid);
        assertThat(ok(call("GET", "/brew-recipes?sort=NEW", fan, null)).get("items").get(0).get("id").asLong()).isEqualTo(kimchiRecipe);
        fails(call("GET", "/brew-recipes?sort=HOT", fan, null), 422, "VALIDATION");

        // 좋아요(멱등) · 취소
        assertThat(call("POST", "/brew-recipes/" + rid + "/like", fan, null).status()).isEqualTo(204);
        assertThat(call("POST", "/brew-recipes/" + rid + "/like", fan, null).status()).isEqualTo(204);
        JsonNode liked = ok(call("GET", "/brew-recipes/" + rid, fan, null));
        assertThat(liked.get("likes").asInt()).isEqualTo(1);
        assertThat(liked.get("likedByMe").asBoolean()).isTrue();
        fails(call("POST", "/brew-recipes/" + rid + "/like", minor, null), 403, "ADULT_REQUIRED");
        fails(call("POST", "/brew-recipes/" + rid + "/like", null, null), 401, null);
        assertThat(call("DELETE", "/brew-recipes/" + rid + "/like", fan, null).status()).isEqualTo(204);
        assertThat(ok(call("GET", "/brew-recipes/" + rid, fan, null)).get("likes").asInt()).isZero();
        ok(call("POST", "/brew-recipes/" + rid + "/like", fan, null));
        assertThat(ok(call("GET", "/brew-recipes?sort=POPULAR", fan, null)).get("items").get(0).get("id").asLong()).isEqualTo(rid);

        // 복사: 일정까지 내 새 배치로, 작성자에게 알림
        JsonNode cloned = ok(call("POST", "/brew-recipes/" + rid + "/clone", fan, Map.of("name", "따라 빚는 막걸리")));
        assertThat(cloned.get("name").asText()).isEqualTo("따라 빚는 막걸리");
        assertThat(cloned.get("kind").asText()).isEqualTo("MAKGEOLLI");
        assertThat(cloned.get("og").asDouble()).isEqualTo(1.080);
        assertThat(cloned.get("targetFg").asDouble()).isEqualTo(1.000);
        assertThat(cloned.get("style").asText()).isEqualTo("MAKGEOLLI_WONJU");
        assertThat(cloned.get("timeline").size()).isEqualTo(4);
        assertThat(cloned.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(notificationTypes(author)).containsOnlyOnce("BREW_RECIPE_CLONED");
        fails(call("POST", "/brew-recipes/" + rid + "/clone", minor, null), 403, "ADULT_REQUIRED");
        ok(call("POST", "/brew-recipes/" + rid + "/clone", author, null)); // 자기 레시피 복사는 알리지 않음
        assertThat(notificationTypes(author)).containsOnlyOnce("BREW_RECIPE_CLONED");
        assertThat(ok(call("GET", "/brew-recipes/" + rid, fan, null)).get("clones").asInt()).isEqualTo(2);
        ok(call("POST", "/brew-recipes/" + kimchiRecipe + "/clone", signup("kid2", false), null)); // 김치는 미성년도 복사 가능

        // 내 공유 목록 · 삭제(본인만)
        assertThat(texts(ok(call("GET", "/me/brew-recipes", author, null)), "name")).containsExactly("솥뫼 단양주");
        fails(call("DELETE", "/me/brew-recipes/" + rid, fan, null), 404, "NOT_FOUND");
        assertThat(call("DELETE", "/me/brew-recipes/" + rid, author, null).status()).isEqualTo(204);
        fails(call("GET", "/brew-recipes/" + rid, fan, null), 404, "NOT_FOUND");
    }

    // ───────── B6 측정 기기 ─────────

    @Test @Order(7)
    void 측정_기기_토큰_분당_한번_범위_검사() throws Exception {
        String a = signup("device", true);
        long id = ok(call("POST", "/me/batches", a, Map.of("name", "기기 연결 사이더", "kind", "CIDER", "og", 1.055))).get("id").asLong();
        assertThat(call("GET", "/me/batches/" + id + "/device-token", a, null).status()).isEqualTo(200); // 없으면 JSON null

        JsonNode t = ok(call("POST", "/me/batches/" + id + "/device-token", a, null));
        String token = t.get("token").asText();
        assertThat(token).startsWith("sdt_").hasSize(44);
        assertThat(t.get("endpoint").asText()).endsWith("/api/v1/device/readings");
        String hash = jdbc.queryForObject("select device_token_hash from ferment_batches where id = ?", String.class, id);
        assertThat(hash).hasSize(64).isNotEqualTo(token).doesNotContain(token.substring(4));
        JsonNode masked = ok(call("GET", "/me/batches/" + id + "/device-token", a, null));
        assertThat(masked.get("token").asText()).isEqualTo("••••" + token.substring(40));
        assertThat(ok(call("GET", "/me/batches/" + id, a, null)).get("deviceConnected").asBoolean()).isTrue();
        fails(call("POST", "/me/batches/" + id + "/device-token", signup("x", true), null), 404, "NOT_FOUND");

        // 로그인 없이 토큰으로
        ok(call("POST", "/device/readings", null, Map.of("token", token, "gravity", 1.050, "tempC", 19.5, "ph", 3.6)));
        JsonNode b = ok(call("GET", "/me/batches/" + id, a, null));
        JsonNode last = b.get("logs").get(b.get("logs").size() - 1);
        assertThat(last.get("gravity").asDouble()).isEqualTo(1.050);
        assertThat(last.get("note").asText()).isEqualTo("측정 기기");
        assertThat(ok(call("GET", "/me/batches/" + id + "/device-token", a, null)).has("lastReadingAt")).isTrue();

        fails(call("POST", "/device/readings", null, Map.of("token", token, "gravity", 1.049)), 429, "LIMIT_REACHED");
        fails(call("POST", "/device/readings", null, Map.of("token", token, "gravity", 1.5)), 422, "VALIDATION");
        fails(call("POST", "/device/readings", null, Map.of("token", token, "tempC", 80)), 422, "VALIDATION");
        fails(call("POST", "/device/readings", null, Map.of("token", token, "ph", 1.0)), 422, "VALIDATION");
        fails(call("POST", "/device/readings", null, Map.of("token", token)), 422, "VALIDATION");
        fails(call("POST", "/device/readings", null, Map.of("token", "sdt_wrong", "gravity", 1.04)), 401, "UNAUTHORIZED");

        // 1분이 지나면 다시 받음
        jdbc.update("update ferment_batches set device_last_reading_at = device_last_reading_at - interval '2' minute where id = ?", id);
        ok(call("POST", "/device/readings", null, Map.of("token", token, "gravity", 1.046)));

        // 토큰 바꾸기 → 예전 토큰은 못 씀, 끊기 → 연결 해제
        String token2 = ok(call("POST", "/me/batches/" + id + "/device-token", a, null)).get("token").asText();
        assertThat(token2).isNotEqualTo(token);
        fails(call("POST", "/device/readings", null, Map.of("token", token, "gravity", 1.04)), 401, "UNAUTHORIZED");
        assertThat(call("DELETE", "/me/batches/" + id + "/device-token", a, null).status()).isEqualTo(204);
        assertThat(ok(call("GET", "/me/batches/" + id, a, null)).get("deviceConnected").asBoolean()).isFalse();
        fails(call("POST", "/device/readings", null, Map.of("token", token2, "gravity", 1.04)), 401, "UNAUTHORIZED");
    }

    // ───────── B7 민속주 아카이브 · 제철 음료 ─────────

    @Test @Order(8)
    void 민속주_아카이브_확장과_제철_음료() throws Exception {
        String adult = login("user@sotdam.dev");
        List<String> slugs = texts(ok(call("GET", "/guides?type=FOLK_DRINK", adult, null)), "slug");
        assertThat(slugs).contains("umeshu-style-plum-liquor", "farmhouse-takju", "glutinous-rice-gamju", "nordic-farmhouse-ale", "agave-sap-pulque",
                "corn-chicha", "sorghum-beer-southern-africa", "palm-sap-wine", "himalayan-millet-brew", "mountain-rice-beer", "dosoju",
                "jongga-gayangju", "gayangju-history", "homebrew-rules-by-country");
        assertThat(texts(ok(call("GET", "/guides?type=FOLK_DRINK", null, null)), "slug")).isEmpty();
        fails(call("GET", "/guides/dosoju", null, null), 403, "ADULT_REQUIRED");
        JsonNode rules = ok(call("GET", "/guides/homebrew-rules-by-country", adult, null));
        assertThat(rules.get("adultOnly").asBoolean()).isTrue();
        assertThat(rules.toString()).contains("법률 자문이 아니며 거주지 규정을 확인하세요");
        assertThat(ok(call("GET", "/guides/gayangju-history", adult, null)).toString()).contains("1909", "1934", "1986", "1995");

        // 원본 파일: 증류 내용·독성 약초 없음, 모든 가이드에 판매 면허 안내
        String raw;
        try (InputStream in = getClass().getResourceAsStream("/seed/guides-v4.json")) { raw = new String(in.readAllBytes(), StandardCharsets.UTF_8); }
        assertThat(raw).doesNotContain("증류", "소줏고리", "백선피", "만병초", "초오", "자리공");
        for (JsonNode g : Json.MAPPER.readTree(raw)) {
            assertThat(g.get("type").asText()).isEqualTo("FOLK_DRINK");
            if (!g.get("slug").asText().equals("dosoju")) assertThat(g.toString()).as(g.get("slug").asText()).contains("면허");
        }

        JsonNode janAnon = ok(call("GET", "/seasonal?month=1", null, null));
        List<String> anonDrinks = texts(janAnon.get("drinks"), "name");
        assertThat(anonDrinks).contains("수정과", "식혜").doesNotContain("도소주");
        for (JsonNode d : janAnon.get("drinks")) assertThat(d.get("alcoholic").asBoolean()).isFalse();
        JsonNode jan = ok(call("GET", "/seasonal?month=1", adult, null));
        assertThat(texts(jan.get("drinks"), "name")).contains("도소주");
        assertThat(texts(jan.get("drinks"), "occasion")).contains("설");
        assertThat(texts(ok(call("GET", "/seasonal?month=12", null, null)).get("drinks"), "name")).contains("수정과").doesNotContain("찹쌀 감주");
        assertThat(texts(ok(call("GET", "/seasonal?month=7", null, null)).get("drinks"), "name")).contains("오미자차", "식혜");
        for (int m = 1; m <= 12; m++) assertThat(ok(call("GET", "/seasonal?month=" + m, adult, null)).get("drinks").size()).as("month " + m).isGreaterThan(0);
    }
}
