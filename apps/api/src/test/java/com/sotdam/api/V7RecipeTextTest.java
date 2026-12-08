package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * 요리 모드 '두 언어로 보기·읽어 주기': GET /recipes/{id}/text?lang=
 * 가짜 Anthropic 서버로 AI 번역을 흉내 낸다(실제 API를 부르지 않음). 한국어는 본문 그대로, 다른 말은 한 번 만들고 저장본을 다시 쓴다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v7text;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.storage.dir=target/test-uploads-v7text",
        "sotdam.ai.anthropic-key=test-key"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class V7RecipeTextTest {
    static final AtomicInteger aiCalls = new AtomicInteger();
    static final HttpServer fake = start();

    /** 받은 단계 앞에 [말] 을 붙여 돌려준다. 프랑스어는 일부러 한 단계를 빼서(짝 안 맞음) 버리는지 본다 */
    static HttpServer start() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            s.createContext("/v1/messages", ex -> {
                aiCalls.incrementAndGet();
                JsonNode req = Json.MAPPER.readTree(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                String system = req.path("system").asText();
                String tag = system.contains("into Japanese") ? "[ja] " : system.contains("into French") ? "[fr] " : "[?] ";
                JsonNode input = Json.MAPPER.readTree(req.path("messages").get(0).path("content").get(0).path("text").asText());
                List<Map<String, Object>> steps = new ArrayList<>();
                for (JsonNode st : input.path("steps")) {
                    List<String> needs = new ArrayList<>();
                    st.path("needs").forEach(n -> needs.add(tag + n.asText()));
                    steps.add(Map.of("text", tag + st.path("text").asText(), "needs", needs));
                }
                if (tag.equals("[fr] ") && !steps.isEmpty()) steps.remove(steps.size() - 1);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("title", tag + input.path("title").asText());
                out.put("steps", steps);
                out.put("summary", tag + input.path("summary").asText());
                out.put("creatorName", tag + input.path("creatorName").asText());
                List<Map<String, Object>> ings = new ArrayList<>();
                input.path("ingredients").forEach(i -> ings.add(Map.of("name", tag + i.path("name").asText(), "note", i.path("note").asText(""))));
                out.put("ingredients", ings);
                List<String> tips = new ArrayList<>();
                input.path("tips").forEach(x -> tips.add(tag + x.asText()));
                out.put("tips", tips);
                byte[] body = Json.write(Map.of("stop_reason", "end_turn",
                        "content", List.of(Map.of("type", "text", "text", Json.write(out))))).getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(200, body.length);
                ex.getResponseBody().write(body);
                ex.close();
            });
            s.start();
            return s;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void ai(DynamicPropertyRegistry r) {
        r.add("sotdam.ai.base-url", () -> "http://127.0.0.1:" + fake.getAddress().getPort());
    }

    @AfterAll
    void stop() { fake.stop(0); }

    @LocalServerPort int port;
    final HttpClient http = HttpClient.newHttpClient();

    record Res(int status, JsonNode body) {}

    Res get(String path) throws Exception {
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()));
    }

    /** 로그인 없이 끝까지 볼 수 있는(잠기지 않은) 레시피 하나 */
    long openRecipe() throws Exception {
        for (JsonNode c : get("/recipes?size=50").body().get("items")) {
            JsonNode d = get("/recipes/" + c.get("id").asLong()).body();
            if (d != null && !d.path("locked").asBoolean() && d.path("steps").size() >= 2) return c.get("id").asLong();
        }
        throw new IllegalStateException("잠기지 않은 레시피가 없어요");
    }

    @Test @Order(1)
    void 한국어는_본문_그대로() throws Exception {
        long id = openRecipe();
        JsonNode d = get("/recipes/" + id).body();
        Res r = get("/recipes/" + id + "/text?lang=ko");
        assertThat(r.status()).isEqualTo(200);
        assertThat(r.body().get("source").asText()).isEqualTo("CONTENT");
        assertThat(r.body().get("steps").size()).isEqualTo(d.get("steps").size());
        assertThat(r.body().get("steps").get(0).get("text").asText()).isEqualTo(d.get("steps").get(0).get("text").asText());
        assertThat(aiCalls.get()).isZero();
    }

    @Test @Order(2)
    void 모르는_언어는_거절() throws Exception {
        assertThat(get("/recipes/" + openRecipe() + "/text?lang=xx").status()).isEqualTo(422);
    }

    @Test @Order(3)
    void 다른_언어는_AI로_한_번_만들고_저장본을_다시_쓴다() throws Exception {
        long id = openRecipe();
        JsonNode d = get("/recipes/" + id).body();
        int before = aiCalls.get();
        Res r = get("/recipes/" + id + "/text?lang=ja");
        assertThat(r.status()).as(String.valueOf(r.body())).isEqualTo(200);
        assertThat(r.body().get("source").asText()).isEqualTo("AI");
        assertThat(r.body().get("title").asText()).startsWith("[ja] ");
        JsonNode steps = r.body().get("steps");
        assertThat(steps.size()).isEqualTo(d.get("steps").size());
        for (int i = 0; i < steps.size(); i++) {
            assertThat(steps.get(i).get("text").asText()).isEqualTo("[ja] " + d.get("steps").get(i).get("text").asText());
            assertThat(steps.get(i).get("needs").size()).isEqualTo(d.get("steps").get(i).get("needs").size());
        }
        assertThat(r.body().get("summary").asText()).startsWith("[ja] ");
        assertThat(r.body().get("creatorName").asText()).startsWith("[ja] ");
        JsonNode ings = r.body().get("ingredients");
        assertThat(ings.size()).isEqualTo(d.get("ingredients").size());
        assertThat(ings.get(0).get("name").asText()).isEqualTo("[ja] " + d.get("ingredients").get(0).get("name").asText());
        assertThat(aiCalls.get()).isEqualTo(before + 1);
        assertThat(get("/recipes/" + id + "/text?lang=ja").body().get("title").asText()).startsWith("[ja] ");
        assertThat(aiCalls.get()).as("두 번째는 저장본").isEqualTo(before + 1);
    }

    @Test @Order(4)
    void 단계_수가_다른_번역은_버린다() throws Exception {
        Res r = get("/recipes/" + openRecipe() + "/text?lang=fr");
        assertThat(r.status()).isEqualTo(503);
        assertThat(r.body().get("code").asText()).isEqualTo("AI_UNAVAILABLE");
    }
}
