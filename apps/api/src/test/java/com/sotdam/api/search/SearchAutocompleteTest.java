package com.sotdam.api.search;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Jamo;
import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;

/** 찾기 자동완성 · 인기 검색어: 입력 중인 한글, 초성, 화면 언어, 같은 사람 한 번만 세기 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class SearchAutocompleteTest {
    @LocalServerPort int port;
    @Autowired SearchService service;
    final HttpClient http = HttpClient.newHttpClient();

    record Res(int status, JsonNode body) {}

    Res call(String method, String path, String token, Object body, String lang) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json")
                .header("Accept-Language", lang == null ? "ko" : lang);
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()));
    }

    Res ac(String q, String lang) throws Exception {
        return call("GET", "/search/autocomplete?size=8&q=" + URLEncoder.encode(q, StandardCharsets.UTF_8), null, null, lang);
    }

    static List<String> titles(JsonNode ac) {
        List<String> out = new ArrayList<>();
        ac.get("recipes").forEach(h -> out.add(h.get("recipe").get("title").asText()));
        return out;
    }

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!"), null).body().get("accessToken").asText();
    }

    @Test
    void 자모로_풀어_쓴다() {
        assertThat(Jamo.of("닭갈비")).isEqualTo("ㄷㅏㄹㄱㄱㅏㄹㅂㅣ");
        assertThat(Jamo.of("김ㅊ")).isEqualTo("ㄱㅣㅁㅊ");
        assertThat(Jamo.of("과")).isEqualTo("ㄱㅗㅏ");
        assertThat(Jamo.of("김치")).startsWith(Jamo.of("김ㅊ"));
        assertThat(Jamo.of("닭")).startsWith(Jamo.of("달"));
        assertThat(SearchService.wordStartIn("Kimchi Fried Rice", "friedri")).isTrue();
        assertThat(SearchService.wordStartIn("Kimchi Fried Rice", "ried")).isFalse();
        assertThat(SearchService.clean("  김치\t\n찌개  ")).isEqualTo("김치 찌개");
        assertThat(SearchService.key("Kimchi  Stew")).isEqualTo("kimchistew");
    }

    @Test @Order(1)
    void 앞부분이_맞는_제목이_먼저_나오고_사진이_함께_온다() throws Exception {
        Res r = ac("김치", "ko");
        assertThat(r.status()).isEqualTo(200);
        List<String> t = titles(r.body());
        assertThat(t).isNotEmpty();
        assertThat(t.get(0).replace(" ", "")).startsWith("김치");
        assertThat(r.body().get("total").asLong()).isGreaterThanOrEqualTo(t.size());
        // 결과 화면(/recipes?q=)과 같은 수
        long total = call("GET", "/recipes?size=1&q=" + URLEncoder.encode("김치", StandardCharsets.UTF_8), null, null, "ko").body().get("total").asLong();
        assertThat(r.body().get("total").asLong()).isEqualTo(total);
        JsonNode first = r.body().get("recipes").get(0);
        assertThat(first.get("match").asText()).isEqualTo("TITLE");
        assertThat(first.get("recipe").has("coverUrl")).isTrue();
        assertThat(first.get("recipe").get("slug").asText()).isNotBlank();
    }

    @Test @Order(2)
    void 입력하는_도중의_한글과_초성으로도_찾는다() throws Exception {
        assertThat(titles(ac("김ㅊ", "ko").body())).anySatisfy(x -> assertThat(x).contains("김치"));
        JsonNode cho = ac("ㄱㅊㅂㅇㅂ", "ko").body();
        assertThat(titles(cho)).anySatisfy(x -> assertThat(x.replace(" ", "")).contains("김치볶음밥"));
        assertThat(cho.get("recipes").get(0).get("match").asText()).isEqualTo("CHOSUNG");
        // 빈 말 · 이상한 말
        assertThat(ac("   ", "ko").body().get("recipes").size()).isZero();
        assertThat(ac("zzqqxxwvv", "ko").body().get("total").asLong()).isZero();
        // 비로그인에게 술 레시피는 안 나온다
        ac("막걸리", "ko").body().get("recipes").forEach(h -> assertThat(h.get("recipe").get("adultOnly").asBoolean()).isFalse());
    }

    @Test @Order(3)
    void 재료_이름은_화면_언어로_다국어_별칭으로도_맞춘다() throws Exception {
        JsonNode ko = ac("두부", "ko").body();
        assertThat(ko.get("lang").asText()).isEqualTo("ko");
        assertThat(ko.get("ingredients")).anySatisfy(i -> assertThat(i.get("name").asText()).isEqualTo("두부"));
        JsonNode en = ac("tofu", "en-US,en;q=0.9").body();
        assertThat(en.get("lang").asText()).isEqualTo("en");
        assertThat(en.get("ingredients")).anySatisfy(i -> {
            assertThat(i.get("slug").asText()).isEqualTo("tofu");
            assertThat(i.get("name").asText()).isNotEqualTo("두부");
            assertThat(i.get("recipeCount").asLong()).isPositive();
        });
        // 영어로 쓴 재료로도 레시피가 나오고, 결과 화면 수와 같다
        assertThat(en.get("recipes").size()).isPositive();
        long total = call("GET", "/recipes?size=1&q=tofu", null, null, "en").body().get("total").asLong();
        assertThat(en.get("total").asLong()).isEqualTo(total);
    }

    @Test @Order(3)
    void 재료는_보이는_이름이_검색어와_맞아야_한다() {
        // 한 글자: 대표 이름 앞부분만 — 별칭 "비엔나소시지"(소시지) · "비정제 설탕"(흑설탕) 때문에 엉뚱한 재료가 뜨지 않게
        var one = service.matchIngredients("비", "비", false, "ko", "비", null, 8);
        assertThat(one).allSatisfy(m -> {
            assertThat(m.display()).startsWith("비");
            assertThat(m.alias()).isNull();
        });
        assertThat(one).noneSatisfy(m -> assertThat(m.display()).isIn("소시지", "흑설탕"));
        assertThat(service.matchIngredients("두", "두", false, "ko", "두", null, 8)).anySatisfy(m -> assertThat(m.display()).isEqualTo("두부"));
        // 두 글자부터는 그 언어 별칭도 — 맞은 별칭을 같이 준다(화면은 별칭을 제목으로)
        assertThat(service.matchIngredients("비엔", "비엔", false, "ko", "비엔", null, 8)).anySatisfy(m -> {
            assertThat(m.display()).isEqualTo("소시지");
            assertThat(m.alias()).isEqualTo("비엔나소시지");
        });
        // 낱말 가운데는 두 글자부터: "설탕" → 흑설탕(대표 이름)은 맞고, 한 글자 "탕"은 가운데로 맞지 않는다
        assertThat(service.matchIngredients("설탕", "설탕", false, "ko", "설탕", null, 8)).anySatisfy(m -> { assertThat(m.display()).isEqualTo("흑설탕"); assertThat(m.alias()).isNull(); });
        assertThat(service.matchIngredients("탕", "탕", false, "ko", "탕", null, 8)).noneSatisfy(m -> assertThat(m.display()).isEqualTo("흑설탕"));
        // 다른 언어 별칭은 정확히 같을 때만: 한국어 화면 "tofu" → 두부, "tof" 는 아무것도
        assertThat(service.matchIngredients("tofu", "tofu", false, "ko", "tofu", "tofu", 8)).anySatisfy(m -> assertThat(m.display()).isEqualTo("두부"));
        assertThat(service.matchIngredients("tof", "tof", false, "ko", "tof", null, 8)).isEmpty();
        // 영어 화면은 영어 이름으로: "sau" → sausage
        assertThat(service.matchIngredients("sau", "sau", false, "en", "sau", null, 8)).anySatisfy(m -> assertThat(m.display()).isEqualTo("sausage"));
    }

    @Test @Order(4)
    void 인기_검색어는_서로_다른_사람_수로_언어마다_센다() throws Exception {
        service.clearCaches();
        String a = login("user@sotdam.dev"), b = login("free@sotdam.dev"), c = login("creator@sotdam.dev");
        // 한 사람이 여러 번 찾아도 한 번
        for (int i = 0; i < 5; i++) assertThat(call("POST", "/search/log", a, Map.of("q", "된장"), "ko").status()).isEqualTo(204);
        Res t1 = call("GET", "/search/trending", null, null, "ko");
        assertThat(t1.body().get("terms")).noneSatisfy(x -> assertThat(x.get("filled").asBoolean() ? "" : x.get("term").asText()).isEqualTo("된장"));
        service.clearCaches();
        call("POST", "/search/log", b, Map.of("q", " 된장 "), "ko");
        call("POST", "/search/log", c, Map.of("q", "김치"), "ko");
        call("POST", "/search/log", a, Map.of("q", "김치"), "ko");
        // 결과가 없는 말은 둘이 찾아도 오르지 않는다
        call("POST", "/search/log", a, Map.of("q", "zzqqxxwvv"), "ko");
        call("POST", "/search/log", b, Map.of("q", "zzqqxxwvv"), "ko");
        // 비로그인도 기록된다(가명 열쇠) · 잘못된 레시피 고르기는 버린다
        assertThat(call("POST", "/search/log", null, Map.of("q", "김치"), "ko").status()).isEqualTo(204);
        assertThat(call("POST", "/search/log", null, Map.of("recipeId", 999999999L), "ko").status()).isEqualTo(204);
        long kimchiId = ac("김치", "ko").body().get("recipes").get(0).get("recipe").get("id").asLong();
        call("POST", "/search/log", a, Map.of("q", "김치", "recipeId", kimchiId), "ko");
        call("POST", "/search/log", b, Map.of("q", "김치", "recipeId", kimchiId), "ko");
        // 영어 화면의 검색은 한국어 순위에 섞이지 않는다
        call("POST", "/search/log", a, Map.of("q", "tofu"), "en");
        call("POST", "/search/log", b, Map.of("q", "tofu"), "en");

        JsonNode tr = call("GET", "/search/trending", null, null, "ko").body();
        assertThat(tr.get("basis").asText()).isEqualTo("SEARCHES");
        List<String> real = new ArrayList<>();
        tr.get("terms").forEach(x -> { if (!x.get("filled").asBoolean()) real.add(x.get("term").asText()); });
        assertThat(real).containsExactly("김치", "된장");
        assertThat(tr.get("terms").get(0).get("rank").asInt()).isEqualTo(1);
        assertThat(tr.get("terms").get(0).get("change").asText()).isEqualTo("NEW");
        assertThat(real).doesNotContain("zzqqxxwvv", "tofu");
        assertThat(tr.get("recipes").get(0).get("id").asLong()).isEqualTo(kimchiId);
        tr.get("recipes").forEach(x -> assertThat(x.get("adultOnly").asBoolean()).isFalse());

        JsonNode en = call("GET", "/search/trending", null, null, "en").body();
        assertThat(en.get("lang").asText()).isEqualTo("en");
        List<String> enReal = new ArrayList<>();
        en.get("terms").forEach(x -> { if (!x.get("filled").asBoolean()) enReal.add(x.get("term").asText()); });
        assertThat(enReal).containsExactly("tofu");

        // 검색어 제안: 많이 찾은 말 중 앞부분이 맞는 것(입력 중인 한글도)
        assertThat(ac("김", "ko").body().get("terms")).anySatisfy(x -> assertThat(x.asText()).isEqualTo("김치"));
        assertThat(ac("된ㅈ", "ko").body().get("terms")).anySatisfy(x -> assertThat(x.asText()).isEqualTo("된장"));
    }
}
