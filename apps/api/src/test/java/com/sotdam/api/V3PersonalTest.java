package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/** v3 B2: 장보기 · 레시피 박스·메모 · 식단 추천 · 내 레시피 가져오기 · AI(규칙) · 공개 요리 후기 · Q&A · 신고 · 팔로우 · 숏폼 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v3personal;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.billing.instant-web-checkout=false",
        "sotdam.ai.anthropic-key=",
        "sotdam.storage.dir=target-b2/test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class V3PersonalTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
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

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText();
    }

    long recipeId(String slug, String token) throws Exception { return ok(call("GET", "/recipes/" + slug, token, null)).get("id").asLong(); }

    static JsonNode item(JsonNode list, String name) {
        for (JsonNode i : list.get("items")) if (i.get("name").asText().equals(name)) return i;
        return null;
    }

    static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    @Test @Order(1)
    void 장보기_합치기_냉장고_건너뛰기() throws Exception {
        String f = login("free@sotdam.dev");
        long kimchi = recipeId("kimchi-fried-rice", f), doenjang = recipeId("doenjang-stew", f);
        ok(call("PUT", "/me/pantry", f, Map.of("items", List.of("김치"))));

        JsonNode l1 = ok(call("POST", "/me/shopping/from-recipe", f, Map.of("recipeId", kimchi, "servings", 2, "skipPantry", true)));
        assertThat(item(l1, "김치")).as("냉장고에 있는 재료는 건너뛴다").isNull();
        JsonNode rice = item(l1, "밥");
        assertThat(rice).isNotNull();
        assertThat(rice.get("grams").asDouble()).isEqualTo(420.0);
        assertThat(rice.get("aisle").asText()).isNotBlank();
        assertThat(rice.get("estPriceKrw").isNull()).isFalse();

        // 같은 재료는 한 줄로: 2인분 420g + 4인분 840g = 1260g
        JsonNode l2 = ok(call("POST", "/me/shopping/from-recipe", f, Map.of("recipeId", kimchi, "servings", 4, "skipPantry", false)));
        rice = item(l2, "밥");
        assertThat(rice.get("grams").asDouble()).isEqualTo(1260.0);
        assertThat(rice.get("recipes").size()).isGreaterThanOrEqualTo(1);
        assertThat(item(l2, "김치")).as("skipPantry=false면 냉장고 재료도 담는다").isNotNull();
        assertThat(l2.get("estTotalKrw").asLong()).isPositive();

        // 물은 장보기에 넣지 않는다
        JsonNode l3 = ok(call("POST", "/me/shopping/from-recipe", f, Map.of("recipeId", doenjang, "servings", 2, "skipPantry", false)));
        assertThat(item(l3, "물")).isNull();

        // 직접 추가 · 체크 · 체크한 것 냉장고로 · 비우기
        JsonNode added = ok(call("POST", "/me/shopping/items", f, Map.of("name", "두부", "amount", "1모")));
        long tofuId = item(added, "두부").get("id").asLong();
        JsonNode checked = ok(call("PATCH", "/me/shopping/items/" + tofuId, f, Map.of("checked", true)));
        assertThat(item(checked, "두부").get("checked").asBoolean()).isTrue();
        ok(call("POST", "/me/shopping/checked-to-pantry", f, null));
        assertThat(ok(call("GET", "/me/pantry", f, null)).toString()).contains("두부");
        ok(call("POST", "/me/shopping/clear-checked", f, null));
        assertThat(item(ok(call("GET", "/me/shopping", f, null)), "두부")).isNull();
    }

    @Test @Order(2)
    void 레시피_박스_FREE_3개_한도와_메모() throws Exception {
        String f = login("free@sotdam.dev");
        long kimchi = recipeId("kimchi-fried-rice", f);
        long first = 0;
        for (int i = 1; i <= 3; i++) {
            JsonNode c = ok(call("POST", "/me/collections", f, Map.of("name", "박스" + i)));
            if (i == 1) first = c.get("id").asLong();
        }
        Res over = call("POST", "/me/collections", f, Map.of("name", "박스4"));
        assertThat(over.status()).isEqualTo(402);
        assertThat(over.body().get("code").asText()).isEqualTo("PLAN_REQUIRED");

        ok(call("POST", "/me/collections/" + first + "/recipes", f, Map.of("recipeId", kimchi)));
        assertThat(ok(call("GET", "/me/collections/containing/" + kimchi, f, null)).toString()).contains(String.valueOf(first));

        // 메모: 없으면 빈 글, 저장 후 다시 읽기, 남에게는 안 보임
        assertThat(ok(call("GET", "/me/notes/" + kimchi, f, null)).get("text").asText()).isEmpty();
        ok(call("PUT", "/me/notes/" + kimchi, f, Map.of("text", "김치는 신김치로, 불 세게")));
        assertThat(ok(call("GET", "/me/notes/" + kimchi, f, null)).get("text").asText()).isEqualTo("김치는 신김치로, 불 세게");
        assertThat(ok(call("GET", "/me/notes/" + kimchi, login("user@sotdam.dev"), null)).get("text").asText()).isEmpty();
    }

    @Test @Order(3)
    void 식단_추천_한식상차림과_FREE_하루_한도() throws Exception {
        String u = login("user@sotdam.dev");
        Map<String, Object> q = new HashMap<>(Map.of("days", 1, "slots", List.of("DINNER"), "people", 2, "style", "KOREAN_SET", "replace", true));
        JsonNode plan = ok(call("POST", "/me/meal-plan/suggest", u, q));
        List<Long> ids = new ArrayList<>();
        for (JsonNode d : plan.get("days")) if (d.get("date").asText().equals(plan.get("weekStart").asText())) for (JsonNode m : d.get("meals")) ids.add(m.get("recipe").get("id").asLong());
        // 밥(김치볶음밥·덮밥 중 하나) + 국(된장찌개) — 카드의 course가 비어 있어도 식단은 자체 분류(FoodFacts)로 짠다
        List<String> slugs = new ArrayList<>();
        for (JsonNode d : plan.get("days")) if (d.get("date").asText().equals(plan.get("weekStart").asText())) for (JsonNode m : d.get("meals")) slugs.add(m.get("recipe").get("slug").asText());
        assertThat(slugs).as(plan.toString()).contains("doenjang-stew").containsAnyOf("kimchi-fried-rice", "chicken-egg-rice-bowl");
        assertThat(slugs.size()).isBetween(3, 4);
        assertThat(ids).doesNotHaveDuplicates();
        assertThat(plan.get("limits").get("suggestDays").asInt()).isEqualTo(7);

        JsonNode shop = ok(call("POST", "/me/meal-plan/to-shopping", u, Map.of("weekStart", plan.get("weekStart").asText())));
        assertThat(shop.get("items").size()).isPositive();

        String f = login("free@sotdam.dev");
        q.put("days", 7);
        JsonNode freePlan = ok(call("POST", "/me/meal-plan/suggest", f, q));
        assertThat(freePlan.get("limits").get("suggestDays").asInt()).isEqualTo(1);
        long filledDays = 0;
        for (JsonNode d : freePlan.get("days")) if (d.get("meals").size() > 0) filledDays++;
        assertThat(filledDays).isEqualTo(1);
    }

    @Test @Order(4)
    void 글로_가져온_내_레시피는_나만_본다() throws Exception {
        String u = login("user@sotdam.dev"), f = login("free@sotdam.dev"), c = login("creator@sotdam.dev");
        String text = "할머니 감자조림 비법\n2인분, 25분\n재료\n감자 2개, 간장 3큰술, 설탕 1큰술, 물 200ml\n만드는 법\n1. 감자를 깍둑 썰어 물에 담가 전분을 뺀다\n2. 냄비에 간장, 설탕, 물을 넣고 감자를 넣어 15분 조린다\n3. 국물이 자작해지면 불을 끈다";
        JsonNode imp = ok(call("POST", "/me/recipes/import", u, Map.of("text", text)));
        JsonNode draft = imp.get("draft");
        assertThat(draft.get("title").asText()).isEqualTo("할머니 감자조림 비법");
        assertThat(draft.get("ingredients").size()).isEqualTo(4);
        assertThat(draft.get("steps").size()).isEqualTo(3);
        assertThat(draft.get("course").asText()).as("식단 역할도 제목으로 추정(조림 → 반찬)").isEqualTo("SIDE");
        assertThat(draft.path("coverUrl").isMissingNode() || draft.path("coverUrl").isNull()).as("이미지는 복사하지 않는다").isTrue();

        JsonNode saved = ok(call("POST", "/me/recipes", u, draft));
        long id = saved.get("id").asLong();
        assertThat(saved.get("status").asText()).isEqualTo("PRIVATE");
        assertThat(ok(call("GET", "/recipes/" + id, u, null)).get("title").asText()).isEqualTo("할머니 감자조림 비법");
        assertThat(ok(call("GET", "/me/recipes", u, null)).toString()).contains("할머니 감자조림 비법");

        // 다른 사람·비로그인·검색·크리에이터 스튜디오에는 없다
        assertThat(call("GET", "/recipes/" + id, f, null).status()).isEqualTo(404);
        assertThat(call("GET", "/recipes/" + id, null, null).status()).isEqualTo(404);
        assertThat(call("GET", "/recipes/" + id + "/cooks", f, null).status()).isEqualTo(404);
        assertThat(ok(call("GET", "/recipes?q=" + enc("감자조림"), f, null)).toString()).doesNotContain("할머니 감자조림 비법");
        assertThat(ok(call("GET", "/recipes?q=" + enc("감자조림"), u, null)).toString()).doesNotContain("할머니 감자조림 비법");
        assertThat(ok(call("GET", "/studio/recipes", c, null)).toString()).doesNotContain("할머니 감자조림 비법");

        // 수정·삭제는 주인만
        assertThat(call("DELETE", "/me/recipes/" + id, f, null).status()).isEqualTo(404);
        assertThat(call("DELETE", "/me/recipes/" + id, u, null).status()).isEqualTo(204);
        assertThat(call("GET", "/recipes/" + id, u, null).status()).isEqualTo(404);
    }

    @Test @Order(5)
    void 링크_가져오기는_내부망을_막는다() throws Exception {
        String u = login("user@sotdam.dev");
        for (String url : List.of("http://127.0.0.1/recipe", "http://localhost:8080/api/v1/me", "http://169.254.169.254/latest/meta-data/",
                "http://10.0.0.5/x", "http://[::1]/x", "file:///etc/passwd", "http://user:pw@example.com/x", "http://example.com:6379/")) {
            Res r = call("POST", "/me/recipes/import", u, Map.of("url", url));
            assertThat(r.status()).as(url).isEqualTo(422);
            assertThat(r.body().get("code").asText()).as(url).isEqualTo("URL_BLOCKED");
        }
        // 사진 가져오기는 AI 키가 없으면 503
        assertThat(call("POST", "/me/recipes/import", u, Map.of("imageUploadId", "nope")).status()).isIn(404, 503);
        assertThat(call("POST", "/me/recipes/import", u, Map.of()).status()).isEqualTo(422);
    }

    @Test @Order(6)
    void AI는_키가_없으면_규칙으로_답하고_한도를_센다() throws Exception {
        String f = login("free@sotdam.dev");
        JsonNode usage = ok(call("GET", "/ai/usage", f, null));
        assertThat(usage.get("plan").asText()).isEqualTo("FREE");
        assertThat(usage.get("pantryRecipe").get("limit").asInt()).isEqualTo(3);

        for (int i = 0; i < 3; i++) {
            JsonNode r = ok(call("POST", "/ai/pantry-recipe", f, Map.of("ingredients", List.of("달걀", "대파", "밥"), "servings", 1)));
            assertThat(r.get("engine").asText()).isEqualTo("RULES");
            assertThat(r.get("remaining").asInt()).isEqualTo(2 - i);
        }
        Res over = call("POST", "/ai/pantry-recipe", f, Map.of("ingredients", List.of("달걀")));
        assertThat(over.status()).isEqualTo(429);
        assertThat(over.body().get("code").asText()).isEqualTo("LIMIT_REACHED");

        JsonNode mold = ok(call("POST", "/ai/ferment-help", f, Map.of("symptom", "표면에 초록색 털 곰팡이가 피었어요")));
        assertThat(mold.get("severity").asText()).isEqualTo("DISCARD");
        assertThat(mold.get("engine").asText()).isEqualTo("RULES");
        assertThat(mold.get("disclaimer").asText()).contains("곰팡이가 의심되면 버리세요");
        JsonNode film = ok(call("POST", "/ai/ferment-help", f, Map.of("symptom", "하얀 막이 얇게 평평하게 생겼어요")));
        assertThat(film.get("severity").asText()).isEqualTo("WATCH");
        assertThat(film.get("disclaimer").asText()).isNotBlank();

        JsonNode sub = ok(call("POST", "/ai/substitute", f, Map.of("ingredient", "버터")));
        assertThat(sub.get("options").size()).isPositive();
        assertThat(ok(call("GET", "/ai/usage", f, null)).get("pantryRecipe").get("used").asInt()).isEqualTo(3);
    }

    @Test @Order(7)
    void 공개_요리_후기_좋아요_크리에이터_답글() throws Exception {
        String f = login("free@sotdam.dev"), u = login("user@sotdam.dev");
        long kimchi = recipeId("kimchi-fried-rice", f);
        long ownerId = ok(call("GET", "/recipes/kimchi-fried-rice", f, null)).get("creator").get("id").asLong();
        String owner = ownerId == ok(call("GET", "/me", login("creator@sotdam.dev"), null)).get("id").asLong() ? login("creator@sotdam.dev") : login("business@sotdam.dev");

        JsonNode cook = ok(call("POST", "/me/cooks", f, Map.of("recipeId", kimchi, "rating", 5, "public", true, "comment", "테스트 후기: 바삭하게 성공")));
        long cookId = cook.get("id").asLong();
        assertThat(cook.get("public").asBoolean()).isTrue();
        assertThat(cook.get("comment").asText()).isEqualTo("테스트 후기: 바삭하게 성공");
        ok(call("POST", "/me/cooks", f, Map.of("recipeId", kimchi, "rating", 3, "note", "비공개 메모"))); // 공개 아님 → 목록에 없음

        ok(call("POST", "/cooks/" + cookId + "/like", u, null));
        ok(call("POST", "/cooks/" + cookId + "/like", u, null)); // 두 번 눌러도 1
        JsonNode page = ok(call("GET", "/recipes/" + kimchi + "/cooks", u, null));
        JsonNode mine = null;
        for (JsonNode c : page.get("items")) if (c.get("id").asLong() == cookId) mine = c;
        assertThat(mine).isNotNull();
        assertThat(mine.get("likes").asInt()).isEqualTo(1);
        assertThat(mine.get("likedByMe").asBoolean()).isTrue();
        assertThat(page.toString()).doesNotContain("비공개 메모");
        assertThat(ok(call("GET", "/recipes/" + kimchi + "/cooks", null, null)).get("items").size()).isPositive(); // 비로그인도 볼 수 있음

        assertThat(call("POST", "/cooks/" + cookId + "/reply", u, Map.of("text", "남의 답글")).status()).isEqualTo(403);
        JsonNode reply = ok(call("POST", "/cooks/" + cookId + "/reply", owner, Map.of("text", "성공 축하해요! 다음엔 김치 국물도 조금")));
        assertThat(reply.get("creatorReply").get("text").asText()).startsWith("성공 축하해요");
        assertThat(ok(call("GET", "/me/notifications", f, null)).toString()).contains("COOK_REPLY");
        assertThat(ok(call("GET", "/studio/cooks", owner, null)).toString()).contains("테스트 후기: 바삭하게 성공");

        ok(call("DELETE", "/cooks/" + cookId + "/like", u, null));
        for (JsonNode c : ok(call("GET", "/recipes/" + kimchi + "/cooks", u, null)).get("items"))
            if (c.get("id").asLong() == cookId) assertThat(c.get("likes").asInt()).isZero();
    }

    @Test @Order(8)
    void 질문_답변_채택과_전문가_상담() throws Exception {
        String f = login("free@sotdam.dev"), u = login("user@sotdam.dev"), biz = login("business@sotdam.dev"), b = login("baker@sotdam.dev");

        Res denied = call("POST", "/community/threads", f, Map.of("board", "FERMENT", "title", "전문가께 묻고 싶어요", "body", "막걸리가 너무 셔요", "expertRequested", true));
        assertThat(denied.status()).isEqualTo(402);
        assertThat(denied.body().get("code").asText()).isEqualTo("PLAN_REQUIRED");

        JsonNode t = ok(call("POST", "/community/threads", u, Map.of("board", "FERMENT", "title", "누룩 냄새가 강해요", "body", "3일째인데 누룩 냄새가 너무 강해요. 정상인가요?", "expertRequested", true)));
        long threadId = t.get("id").asLong();
        assertThat(t.get("expertRequested").asBoolean()).isTrue();
        assertThat(ok(call("GET", "/studio/expert-questions", biz, null)).toString()).contains("누룩 냄새가 강해요");
        assertThat(ok(call("GET", "/me/notifications", biz, null)).toString()).contains("EXPERT_QUESTION");

        JsonNode a1 = ok(call("POST", "/community/threads/" + threadId + "/answers", b, Map.of("body", "저는 제빵만 해서 잘 모르겠지만 환기를 해 보세요")));
        JsonNode a2 = ok(call("POST", "/community/threads/" + threadId + "/answers", biz, Map.of("body", "초기 3~4일은 누룩 향이 강한 게 정상이에요. 하루 한 번 저어 주세요.")));
        assertThat(a2.get("author").get("badge").asText()).isEqualTo("EXPERT");
        ok(call("POST", "/community/answers/" + a1.get("id").asLong() + "/helpful", f, null));
        assertThat(call("POST", "/community/answers/" + a2.get("id").asLong() + "/accept", f, null).status()).isEqualTo(403);

        Integer before = jdbc.queryForObject("select count(*) from engagements where event_type = 'EXPERT_ANSWER'", Integer.class);
        assertThat(call("POST", "/community/answers/" + a2.get("id").asLong() + "/accept", u, null).status()).isEqualTo(204);
        assertThat(call("POST", "/community/answers/" + a1.get("id").asLong() + "/accept", u, null).status()).isEqualTo(409);
        Integer after = jdbc.queryForObject("select count(*) from engagements where event_type = 'EXPERT_ANSWER'", Integer.class);
        assertThat(after).isEqualTo(before + 1);

        JsonNode d = ok(call("GET", "/community/threads/" + threadId, null, null));
        assertThat(d.get("thread").get("acceptedAnswerId").asLong()).isEqualTo(a2.get("id").asLong());
        assertThat(d.get("thread").get("status").asText()).isEqualTo("ANSWERED");
        assertThat(d.get("answers").get(0).get("accepted").asBoolean()).isTrue();
        assertThat(ok(call("GET", "/community/threads?board=FERMENT&expert=true", null, null)).toString()).contains("누룩 냄새가 강해요");
        assertThat(ok(call("GET", "/community/threads?mine=true", u, null)).toString()).contains("누룩 냄새가 강해요");
        assertThat(ok(call("GET", "/community/threads?q=" + enc("누룩 냄새"), null, null)).get("items").size()).isPositive();
        assertThat(ok(call("GET", "/me/notifications", biz, null)).toString()).contains("ANSWER_ACCEPTED");
    }

    @Test @Order(9)
    void 신고를_숨김_처리하면_대상이_사라진다() throws Exception {
        String f = login("free@sotdam.dev"), u = login("user@sotdam.dev"), m = login("master@sotdam.dev");
        long threadId = ok(call("POST", "/community/threads", f, Map.of("board", "GENERAL", "title", "광고성 글 테스트", "body", "싸게 팝니다 연락주세요"))).get("id").asLong();
        assertThat(call("POST", "/reports", u, Map.of("targetType", "THREAD", "targetId", threadId, "reason", "광고 글이에요")).status()).isEqualTo(204);
        assertThat(call("POST", "/reports", u, Map.of("targetType", "THREAD", "targetId", 999_999, "reason", "없는 글")).status()).isEqualTo(404);
        assertThat(call("GET", "/master/reports", u, null).status()).isEqualTo(403);

        long reportId = -1;
        for (JsonNode r : ok(call("GET", "/master/reports", m, null)))
            if (r.get("targetType").asText().equals("THREAD") && r.get("targetId").asLong() == threadId) reportId = r.get("id").asLong();
        assertThat(reportId).isPositive();
        JsonNode res = ok(call("POST", "/master/reports/" + reportId + "/resolve", m, Map.of("action", "HIDE_TARGET", "note", "광고")));
        assertThat(res.get("status").asText()).isEqualTo("ACTIONED");
        assertThat(call("GET", "/community/threads/" + threadId, null, null).status()).isEqualTo(404);
        assertThat(ok(call("GET", "/community/threads?board=GENERAL", null, null)).toString()).doesNotContain("광고성 글 테스트");
        assertThat(ok(call("GET", "/me/notifications", u, null)).toString()).contains("REPORT_RESOLVED");
        assertThat(call("POST", "/master/reports/" + reportId + "/resolve", m, Map.of("action", "DISMISS")).status()).isEqualTo(409);
    }

    @Test @Order(10)
    void 팔로우와_피드() throws Exception {
        String f = login("free@sotdam.dev");
        JsonNode page = ok(call("GET", "/creators/flourlab", f, null));
        long bakerId = page.get("creator").get("id").asLong();
        assertThat(page.get("following").asBoolean()).isFalse();
        long followers = page.get("followers").asLong();

        assertThat(call("POST", "/creators/" + bakerId + "/follow", f, null).status()).isEqualTo(204);
        page = ok(call("GET", "/creators/flourlab", f, null));
        assertThat(page.get("following").asBoolean()).isTrue();
        assertThat(page.get("followers").asLong()).isEqualTo(followers + 1);
        assertThat(ok(call("GET", "/me/following", f, null)).toString()).contains(String.valueOf(bakerId));
        assertThat(ok(call("GET", "/me/feed", f, null)).toString()).contains("salt-butter-roll");
        assertThat(ok(call("GET", "/me/notifications", login("baker@sotdam.dev"), null)).toString()).contains("NEW_FOLLOWER");
        assertThat(ok(call("GET", "/home", f, null)).has("following")).isTrue();

        assertThat(call("DELETE", "/creators/" + bakerId + "/follow", f, null).status()).isEqualTo(204);
        assertThat(ok(call("GET", "/creators/flourlab", null, null)).get("followers").asLong()).isEqualTo(followers);
        assertThat(call("POST", "/creators/" + ok(call("GET", "/me", f, null)).get("id").asLong() + "/follow", f, null).status()).isIn(404, 409);
    }

    @Test @Order(11)
    void 숏폼_FREE는_8개마다_광고_구독자는_없음() throws Exception {
        String f = login("free@sotdam.dev"), u = login("user@sotdam.dev");
        JsonNode free = ok(call("GET", "/shorts", f, null));
        JsonNode items = free.get("items");
        int content = 0, ads = 0;
        for (JsonNode i : items) if ("AD".equals(i.get("kind").asText())) ads++; else content++;
        assertThat(content).isEqualTo(10);
        assertThat(ads).isEqualTo(1);
        assertThat(items.get(8).get("kind").asText()).isEqualTo("AD");
        assertThat(free.get("nextCursor").isNull()).isFalse();

        JsonNode paid = ok(call("GET", "/shorts", u, null));
        for (JsonNode i : paid.get("items")) assertThat(i.get("kind").asText()).isNotEqualTo("AD");

        JsonNode next = ok(call("GET", "/shorts?cursor=" + free.get("nextCursor").asText(), f, null));
        assertThat(next.get("items").get(0).get("id").asText()).isNotEqualTo(items.get(0).get("id").asText());

        String sid = paid.get("items").get(0).get("id").asText();
        assertThat(call("POST", "/shorts/" + sid + "/like", u, null).status()).isEqualTo(204);
        JsonNode again = ok(call("GET", "/shorts", u, null)).get("items").get(0);
        assertThat(again.get("likes").asLong()).isEqualTo(1);
        assertThat(again.get("likedByMe").asBoolean()).isTrue();
        assertThat(call("DELETE", "/shorts/" + sid + "/like", u, null).status()).isEqualTo(204);
        assertThat(ok(call("GET", "/shorts", u, null)).get("items").get(0).get("likes").asLong()).isZero();
        assertThat(call("POST", "/shorts/NOPE:1/like", u, null).status()).isEqualTo(404);
    }
}
