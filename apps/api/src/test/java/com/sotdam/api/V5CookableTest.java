package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.UserRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.*;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;

/** v5 "지금 만들 수 있는 요리": 재료 알아보기·한 줄씩 맞추기·점수·묶음·이것만 사면·필터·저장된 냉장고·호출 한도 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v5cookable;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.storage.dir=target/test-uploads-v5"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class V5CookableTest {
    @LocalServerPort int port;
    @Autowired RecipeRepository recipes;
    @Autowired UserRepository users;
    final HttpClient http = HttpClient.newHttpClient();

    long tofuId, pastaId, porkId, adultId;
    String user; // 대부분의 분석은 이 사용자로(호출 한도는 사용자마다)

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

    String signup(String name, boolean adult) throws Exception {
        String email = name + "-" + UUID.randomUUID().toString().substring(0, 8) + "@test.dev";
        String t = ok(call("POST", "/auth/signup", null, Map.of("email", email, "password", "sotdam1234!", "displayName", name, "over14", true))).get("accessToken").asText();
        if (adult) ok(call("POST", "/me/adult-verification", t, Map.of("birthDate", "1990-01-01", "name", name)));
        return t;
    }

    static RecipeDtos.Ingredient ing(String name, String household, Double grams) { return new RecipeDtos.Ingredient(name, household, grams, null, null); }

    long recipe(String slug, String title, boolean adult, List<RecipeDtos.Ingredient> ings) {
        Recipe r = new Recipe();
        r.setSlug(slug); r.setTitle(title); r.setSummary("v5 테스트"); r.setCountry("KR"); r.setCategory("COOKING"); r.setDifficulty("EASY");
        r.setTotalMinutes(20); r.setServings(2); r.setAccessType("FREE"); r.setStatus("PUBLISHED"); r.setAdultOnly(adult);
        r.setCreatorId(users.findAll().get(0).getId());
        r.setIngredients(new ArrayList<>(ings));
        r.setSteps(new ArrayList<>(List.of(new RecipeDtos.Step(1, "재료를 손질해요.", List.of(), null, null, List.of(), null, null))));
        return recipes.save(r).getId();
    }

    @BeforeAll
    void setUp() throws Exception {
        tofuId = recipe("v5-tofu", "v5 두부조림", false, List.of(ing("두부", "1모", 300.0), ing("대파", "1/2대", 30.0), ing("간장", "2큰술", 36.0),
                ing("소금", "약간", null), ing("통깨", "약간", null)));
        pastaId = recipe("v5-pasta", "v5 크림 파스타", false, List.of(ing("스파게티", "2인분", 200.0), ing("생크림", "1컵", 200.0),
                ing("베이컨", "3줄", 60.0), ing("소금", "약간", null), ing("후추", "약간", null)));
        porkId = recipe("v5-pork", "v5 제육볶음", false, List.of(ing("돼지고기", "300g", 300.0), ing("양파", "1/2개", 100.0),
                ing("고추장", "2큰술", 38.0), ing("대파", "1/2대", 30.0), ing("마늘", "2쪽", 10.0), ing("깻잎", "취향껏(선택)", null)));
        adultId = recipe("v5-adult", "v5 두부 술안주", true, List.of(ing("두부", "1모", 300.0), ing("소금", "약간", null)));
        user = signup("cook", false);
    }

    Map<String, Object> q(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    static List<Map<String, Object>> items(String... names) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String n : names) out.add(Map.of("name", n));
        return out;
    }

    /** 결과에서 레시피 찾기 → [묶음, 항목] */
    static Object[] find(JsonNode res, long id) {
        for (String tier : List.of("ready", "almost", "shopping"))
            for (JsonNode c : res.get(tier)) if (c.get("recipe").get("id").asLong() == id) return new Object[]{tier, c};
        return null;
    }

    static JsonNode line(JsonNode c, String name) {
        for (JsonNode l : c.get("ingredients")) if (l.get("name").asText().equals(name)) return l;
        throw new AssertionError("재료 줄 없음: " + name);
    }

    JsonNode cook(String token, Map<String, Object> body) throws Exception { return ok(call("POST", "/pantry/cookable", token, body)); }

    // ───────── 알아보기 ─────────

    @Test @Order(1)
    void 재료_알아보기_다른이름_외국어_초성_오타_후보() throws Exception {
        JsonNode r = ok(call("POST", "/pantry/recognize", null, Map.of("inputs",
                List.of("두부", "tofu", "豆腐", "ㄷㅂ", "삼겹싸", "고기", "두부 1모", "돼지 앞다리살 500g", "냉동 새우", "간장", "쀍뛟"))));
        assertThat(r.size()).isEqualTo(11);
        assertThat(r.get(0).get("slug").asText()).isEqualTo("tofu");
        assertThat(r.get(0).get("confidence").asDouble()).isEqualTo(1.0);
        assertThat(r.get(0).get("zone").asText()).isEqualTo("FRIDGE");
        assertThat(r.get(1).get("slug").asText()).isEqualTo("tofu");
        assertThat(r.get(1).get("name").asText()).isEqualTo("두부");
        assertThat(r.get(2).get("slug").asText()).isEqualTo("tofu");
        // 초성: 두부가 바로 잡히거나 후보에 있다
        JsonNode cho = r.get(3);
        List<String> choSlugs = new ArrayList<>();
        if (cho.has("slug")) choSlugs.add(cho.get("slug").asText());
        cho.get("candidates").forEach(c -> choSlugs.add(c.get("slug").asText()));
        assertThat(choSlugs).contains("tofu");
        // 오타 1자
        assertThat(r.get(4).get("slug").asText()).isEqualTo("pork-belly");
        assertThat(r.get(4).get("confidence").asDouble()).isLessThan(1.0);
        // 애매하면 후보(최대 5개)
        JsonNode mush = r.get(5);
        assertThat(mush.has("slug")).isFalse();
        assertThat(mush.get("candidates").size()).isBetween(2, 5);
        List<String> mushSlugs = new ArrayList<>();
        mush.get("candidates").forEach(c -> mushSlugs.add(c.get("slug").asText()));
        assertThat(mushSlugs).contains("pork", "beef");
        // 양·단위 떼기, 이름 안의 재료, 냉동 → 냉동실, 양념 → 양념 칸
        assertThat(r.get(6).get("slug").asText()).isEqualTo("tofu");
        assertThat(r.get(7).get("slug").asText()).isEqualTo("pork");
        assertThat(r.get(8).get("slug").asText()).isEqualTo("shrimp");
        assertThat(r.get(8).get("zone").asText()).isEqualTo("FREEZER");
        assertThat(r.get(9).get("zone").asText()).isEqualTo("SEASONING");
        assertThat(r.get(10).has("slug")).isFalse();
        assertThat(r.get(10).get("confidence").asDouble()).isZero();
    }

    // ───────── 맞추기 ─────────

    @Test @Order(2)
    void 같은재료_같은종류_기본양념으로_바로() throws Exception {
        JsonNode res = cook(user, q("items", items("두부", "쪽파", "통깨")));
        Object[] f = find(res, tofuId);
        assertThat(f).isNotNull();
        assertThat(f[0]).isEqualTo("ready");
        JsonNode c = (JsonNode) f[1];
        assertThat(line(c, "두부").get("via").asText()).isEqualTo("EXACT");
        assertThat(line(c, "두부").get("role").asText()).isEqualTo("MAIN");
        assertThat(line(c, "대파").get("via").asText()).isEqualTo("GROUP");
        assertThat(line(c, "대파").get("matchedWith").asText()).isEqualTo("쪽파");
        assertThat(line(c, "간장").get("status").asText()).isEqualTo("STAPLE");
        assertThat(line(c, "간장").get("role").asText()).isEqualTo("SEASONING");
        assertThat(line(c, "소금").get("status").asText()).isEqualTo("STAPLE");
        assertThat(line(c, "통깨").get("role").asText()).isEqualTo("GARNISH");
        assertThat(c.get("score").asInt()).isEqualTo(100);
        assertThat(c.get("mainCoverage").asDouble()).isEqualTo(1.0);
        assertThat(c.get("reason").asText()).isNotBlank();
        assertThat(texts(res.get("basicsAssumed"))).contains("소금", "간장");
        assertThat(res.get("analyzedRecipes").asInt()).isGreaterThan(3);
        // 카드는 레시피 카드 모양 그대로
        assertThat(c.get("recipe").get("title").asText()).isEqualTo("v5 두부조림");
        assertThat(c.get("recipe").get("access").asText()).isEqualTo("FREE");

        // 외국어로 적어도 같은 재료(다른 이름)
        JsonNode alias = (JsonNode) find(cook(user, q("items", items("tofu", "쪽파", "통깨"))), tofuId)[1];
        assertThat(line(alias, "두부").get("via").asText()).isEqualTo("ALIAS");
        assertThat(line(alias, "두부").get("status").asText()).isEqualTo("HAVE");
    }

    static List<String> texts(JsonNode arr) {
        List<String> out = new ArrayList<>();
        if (arr != null) arr.forEach(n -> out.add(n.asText()));
        return out;
    }

    @Test @Order(3)
    void 기본양념_있다고보기_끄면_소금이_빠진다() throws Exception {
        JsonNode res = cook(user, q("items", items("두부", "쪽파", "통깨"), "assumeBasics", false));
        Object[] f = find(res, tofuId);
        assertThat(f[0]).isEqualTo("almost"); // 간장·소금 2개 빠짐, 주재료는 있음
        JsonNode c = (JsonNode) f[1];
        assertThat(line(c, "소금").get("status").asText()).isEqualTo("MISSING");
        assertThat(line(c, "간장").get("status").asText()).isEqualTo("MISSING");
        assertThat(c.get("counts").get("missing").asInt()).isEqualTo(2);
        assertThat(c.get("score").asInt()).isLessThan(100);
        assertThat(texts(res.get("basicsAssumed"))).isEmpty();
        assertThat(c.get("reason").asText()).contains("만 사면");
    }

    @Test @Order(4)
    void 대체재료로_맞추기_끄면_주재료가_빠져_바로가_아니다() throws Exception {
        JsonNode res = cook(user, q("items", items("스파게티", "우유", "버터", "베이컨")));
        Object[] f = find(res, pastaId);
        assertThat(f[0]).isEqualTo("ready");
        JsonNode c = (JsonNode) f[1];
        JsonNode cream = line(c, "생크림");
        assertThat(cream.get("status").asText()).isEqualTo("SUBSTITUTE");
        assertThat(cream.get("via").asText()).isEqualTo("SUBSTITUTE");
        assertThat(cream.get("substitute").get("ratio").asText()).isNotBlank();
        assertThat(cream.get("matchedWith").asText()).contains("우유").contains("버터");
        assertThat(c.get("score").asInt()).isBetween(50, 99);
        assertThat(c.get("reason").asText()).contains("생크림 대신");
        assertThat(c.get("counts").get("substitute").asInt()).isEqualTo(1);

        JsonNode off = cook(user, q("items", items("스파게티", "우유", "버터", "베이컨"), "allowSubstitutes", false));
        Object[] g = find(off, pastaId);
        assertThat(g).isNotNull();
        assertThat(g[0]).isEqualTo("shopping"); // 주재료(생크림)가 없으면 READY·ALMOST가 될 수 없다
        JsonNode gc = (JsonNode) g[1];
        assertThat(line(gc, "생크림").get("status").asText()).isEqualTo("MISSING");
        assertThat(line(gc, "생크림").get("role").asText()).isEqualTo("MAIN");
        assertThat(line(gc, "생크림").get("priceKrw").asInt()).isPositive();
        assertThat(gc.get("missingCostKrw").asInt()).isPositive();
        assertThat(gc.get("mainCoverage").asDouble()).isLessThan(1.0).isGreaterThanOrEqualTo(0.5);
    }

    @Test @Order(5)
    void 바로_조금만사면_장보기_기준과_주재료_없으면_제외() throws Exception {
        // 삼겹살 → 돼지고기(같은 종류). 빠진 것: 고추장·마늘 2개 → ALMOST, 깻잎은 선택 재료라 세지 않음
        JsonNode a = (JsonNode) find(cook(user, q("items", items("삼겹살", "양파", "대파"))), porkId)[1];
        assertThat(a.get("tier").asText()).isEqualTo("ALMOST");
        assertThat(line(a, "돼지고기").get("via").asText()).isEqualTo("GROUP");
        assertThat(line(a, "깻잎").get("role").asText()).isEqualTo("OPTIONAL");
        assertThat(a.get("counts").get("missing").asInt()).isEqualTo(2);
        assertThat(a.get("counts").get("total").asInt()).isEqualTo(5);

        // maxMissing=1이면 같은 상황이 장보기로
        Object[] s = find(cook(user, q("items", items("삼겹살", "양파", "대파"), "maxMissing", 1)), porkId);
        assertThat(s[0]).isEqualTo("shopping");

        // 주재료(돼지고기·양파)가 없으면 어느 묶음에도 없다(주재료 절반 미만)
        assertThat(find(cook(user, q("items", items("마늘", "고추장"))), porkId)).isNull();
    }

    @Test @Order(6)
    void 양이_부족하면_점수가_내려가고_기한_임박이면_올라간다() throws Exception {
        JsonNode base = (JsonNode) find(cook(user, q("items", items("삼겹살", "양파", "대파"))), porkId)[1];
        int baseScore = base.get("score").asInt();

        List<Map<String, Object>> shortItems = new ArrayList<>(items("양파", "대파"));
        shortItems.add(Map.of("name", "삼겹살", "qty", 100, "unit", "g"));
        JsonNode sh = (JsonNode) find(cook(user, q("items", shortItems)), porkId)[1];
        assertThat(line(sh, "돼지고기").get("enough").asBoolean()).isFalse();
        assertThat(sh.get("score").asInt()).isLessThan(baseScore);
        assertThat(sh.get("reason").asText()).contains("모자라요");

        List<Map<String, Object>> plenty = new ArrayList<>(items("양파", "대파"));
        plenty.add(Map.of("name", "삼겹살", "qty", 1, "unit", "kg"));
        JsonNode pl = (JsonNode) find(cook(user, q("items", plenty)), porkId)[1];
        assertThat(line(pl, "돼지고기").get("enough").asBoolean()).isTrue();
        assertThat(line(pl, "양파").path("enough").isBoolean()).isFalse(); // 양을 안 적으면 모름(null — 응답에서는 빠짐)
        assertThat(pl.get("score").asInt()).isEqualTo(baseScore);

        List<Map<String, Object>> exp = new ArrayList<>(items("양파", "대파"));
        exp.add(Map.of("name", "삼겹살", "bestBefore", Months.today().plusDays(1).toString()));
        JsonNode ex = (JsonNode) find(cook(user, q("items", exp)), porkId)[1];
        assertThat(ex.get("score").asInt()).isEqualTo(Math.min(100, baseScore + 5));
        assertThat(texts(ex.get("usesExpiring"))).containsExactly("삼겹살");
        assertThat(line(ex, "돼지고기").get("expiringSoon").asBoolean()).isTrue();
    }

    @Test @Order(7)
    void 이것만_사면() throws Exception {
        JsonNode res = cook(user, q("items", items("삼겹살", "양파", "대파", "마늘")));
        JsonNode c = (JsonNode) find(res, porkId)[1];
        assertThat(c.get("tier").asText()).isEqualTo("ALMOST");
        assertThat(c.get("reason").asText()).isEqualTo("고추장 2큰술만 사면 만들 수 있어요.");
        JsonNode buy = null;
        for (JsonNode b : res.get("bestBuys")) if (b.get("name").asText().equals("고추장")) buy = b;
        assertThat(buy).isNotNull();
        assertThat(buy.get("slug").asText()).isEqualTo("gochujang");
        assertThat(texts(buy.get("recipeIds"))).contains(String.valueOf(porkId));
        assertThat(buy.get("unlocks").asInt()).isEqualTo(buy.get("recipeIds").size());
        assertThat(buy.get("priceKrw").asInt()).isPositive();
        assertThat(res.get("bestBuys").size()).isLessThanOrEqualTo(5);
        // 많이 여는 순
        int prev = Integer.MAX_VALUE;
        for (JsonNode b : res.get("bestBuys")) {
            assertThat(b.get("unlocks").asInt()).isLessThanOrEqualTo(prev);
            prev = b.get("unlocks").asInt();
        }
    }

    @Test @Order(8)
    void 필터_알레르기_뺄재료_성인() throws Exception {
        List<Map<String, Object>> pasta = items("스파게티", "우유", "버터", "베이컨");
        assertThat(find(cook(user, q("items", pasta, "allergenFree", List.of("MILK"))), pastaId)).isNull();
        assertThat(find(cook(user, q("items", pasta, "exclude", List.of("베이컨"))), pastaId)).isNull();
        assertThat(find(cook(user, q("items", pasta, "maxMinutes", 10)), pastaId)).isNull();
        assertThat(find(cook(user, q("items", pasta, "category", "BAKING")), pastaId)).isNull();

        // 비로그인: 저장 없이 items만으로 분석, 성인 레시피는 안 보임
        JsonNode anon = ok(call("POST", "/pantry/cookable", null, q("items", items("두부", "쪽파", "통깨"))));
        assertThat(find(anon, tofuId)).isNotNull();
        assertThat(find(anon, adultId)).isNull();
        assertThat(find(cook(user, q("items", items("두부"))), adultId)).isNull(); // 성인 확인 안 한 사용자
        String adult = signup("adult", true);
        assertThat(find(cook(adult, q("items", items("두부"))), adultId)).isNotNull();
    }

    // ───────── 저장된 냉장고 ─────────

    @Test @Order(9)
    void 두는곳_양_기한_저장과_이름목록_동기화_재고_합치기() throws Exception {
        String u = signup("fridge", false);
        String soon = Months.today().plusDays(2).toString();
        JsonNode saved = ok(call("PUT", "/me/pantry/entries", u, Map.of("items", List.of(
                Map.of("name", "두부", "zone", "FRIDGE", "qty", 1, "unit", "모", "bestBefore", soon),
                Map.of("name", "간장"), Map.of("name", "쪽파")))));
        assertThat(saved.size()).isEqualTo(3);
        assertThat(saved.get(0).get("slug").asText()).isEqualTo("tofu");
        assertThat(saved.get(1).get("zone").asText()).isEqualTo("SEASONING");
        assertThat(texts(ok(call("GET", "/me/pantry", u, null)))).containsExactly("두부", "간장", "쪽파");

        // 기존 이름 목록을 바꾸면 자세한 정보도 따라간다(남은 것은 유지, 새 이름은 추정)
        ok(call("PUT", "/me/pantry", u, Map.of("items", List.of("두부", "달걀", "쪽파", "통깨"))));
        JsonNode e = ok(call("GET", "/me/pantry/entries", u, null));
        assertThat(e.size()).isEqualTo(4);
        assertThat(e.get(0).get("qty").asDouble()).isEqualTo(1.0);
        assertThat(e.get(0).get("bestBefore").asText()).isEqualTo(soon);
        assertThat(e.get(1).get("name").asText()).isEqualTo("달걀");
        assertThat(e.get(1).get("zone").asText()).isEqualTo("FRIDGE");
        assertThat(e.get(1).get("slug").asText()).isEqualTo("egg");

        // 잘못된 값
        assertThat(call("PUT", "/me/pantry/entries", u, Map.of("items", List.of(Map.of("name", "두부", "zone", "ATTIC")))).status()).isEqualTo(422);
        assertThat(call("PUT", "/me/pantry/entries", u, Map.of("items", List.of(Map.of("name", "두부", "qty", 1, "unit", "lb")))).status()).isEqualTo(422);
        assertThat(call("GET", "/me/pantry/entries", null, null).status()).isEqualTo(401);

        // items 없이 부르면 저장된 냉장고로 분석(두부 1모 = 300g → 양 충분, 기한 2일 → 곧 기한)
        JsonNode res = cook(u, q());
        JsonNode c = (JsonNode) find(res, tofuId)[1];
        assertThat(c.get("tier").asText()).isEqualTo("READY");
        assertThat(line(c, "두부").get("enough").asBoolean()).isTrue();
        assertThat(texts(c.get("usesExpiring"))).containsExactly("두부");
        assertThat(c.get("reason").asText()).contains("기한이 가까운 두부를");
        assertThat(find(cook(u, q("useSaved", false, "items", items("양파"))), tofuId)).isNull();

        // 재고(v4)도 합친다: 생크림 재고 → 크림 파스타의 생크림이 HAVE
        ok(call("POST", "/me/inventory", u, Map.of("name", "생크림", "qty", 500, "unit", "ml")));
        JsonNode inv = (JsonNode) find(cook(u, q("items", items("스파게티", "베이컨"))), pastaId)[1];
        assertThat(line(inv, "생크림").get("status").asText()).isEqualTo("HAVE");
        JsonNode noInv = (JsonNode) find(cook(u, q("items", items("스파게티", "베이컨"), "includeInventory", false)), pastaId)[1];
        assertThat(line(noInv, "생크림").get("status").asText()).isEqualTo("MISSING");
    }

    @Test @Order(10)
    void 호출_한도() throws Exception {
        String u = signup("limit", false);
        for (int i = 0; i < 30; i++) assertThat(call("POST", "/pantry/cookable", u, q("items", items("두부"))).status()).isEqualTo(200);
        Res over = call("POST", "/pantry/cookable", u, q("items", items("두부")));
        assertThat(over.status()).isEqualTo(429);
        assertThat(over.body().get("code").asText()).isEqualTo("LIMIT_REACHED");
        // 다른 사용자는 따로 센다
        assertThat(call("POST", "/pantry/cookable", user, q("items", items("두부"))).status()).isEqualTo(200);
    }

    @Autowired com.sotdam.api.pantry.CookableService cookableService;

    /** 마지막에: 레시피 1,000개를 더 넣고 분석 시간 확인(정리된 레시피는 메모리에 두고 재사용) */
    @Test @Order(11)
    void 레시피_천개에서도_빠르게() throws Exception {
        long creator = users.findAll().get(0).getId();
        List<Recipe> many = new ArrayList<>();
        String[][] pool = {{"두부", "300"}, {"돼지고기", "300"}, {"양파", "100"}, {"대파", "30"}, {"감자", "200"}, {"당근", "100"}, {"달걀", "100"}, {"김치", "150"}};
        long t0 = System.currentTimeMillis();
        for (int i = 0; i < 1000; i++) {
            Recipe r = new Recipe();
            r.setSlug("v5-bulk-" + i); r.setTitle("v5 대량 " + i); r.setCountry("KR"); r.setCategory("COOKING"); r.setDifficulty("EASY");
            r.setTotalMinutes(10 + i % 50); r.setServings(2); r.setAccessType("FREE"); r.setStatus("PUBLISHED"); r.setCreatorId(creator);
            List<RecipeDtos.Ingredient> ings = new ArrayList<>();
            for (int k = 0; k < 6; k++) { String[] p = pool[(i + k * 3) % pool.length]; ings.add(ing(p[0], p[1] + "g", Double.parseDouble(p[1]))); }
            ings.add(ing("간장", "1큰술", 18.0)); ings.add(ing("소금", "약간", null));
            r.setIngredients(ings);
            many.add(r);
        }
        recipes.saveAll(many);
        long t1 = System.currentTimeMillis();
        var query = new com.sotdam.api.pantry.PantryDtos.CookableQuery(List.of(new com.sotdam.api.pantry.PantryDtos.PantryEntry("두부", null, null, null, null, null),
                new com.sotdam.api.pantry.PantryDtos.PantryEntry("양파", null, null, null, null, null),
                new com.sotdam.api.pantry.PantryDtos.PantryEntry("돼지고기", null, null, null, null, null)), null, null, null, null, null, null, null, null, null, null, null, null, null);
        long c0 = System.nanoTime();
        var cold = cookableService.analyze(null, query);
        long c1 = System.nanoTime();
        var warm = cookableService.analyze(null, query);
        long c2 = System.nanoTime();
        System.out.println("v5 cookable 1k: 저장 " + (t1 - t0) + "ms, 첫 분석(정리 포함) " + (c1 - c0) / 1_000_000 + "ms, 다음 분석 " + (c2 - c1) / 1_000_000 + "ms");
        assertThat(cold.analyzedRecipes()).isEqualTo(warm.analyzedRecipes());
        assertThat(warm.analyzedRecipes()).isGreaterThan(1000);
        assertThat((c2 - c1) / 1_000_000).isLessThan(300);
    }
}
