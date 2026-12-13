package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.RecipeRepository;
import com.sun.net.httpserver.HttpServer;
import com.sotdam.api.video.StepVideoService;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** AI 조리 단계 영상: 가짜 영상 AI 가 돌려준 mp4 를 저장하고 단계의 loopVideoUrl(#ai) 로 넣는다. 마스터만 볼 수 있다. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class StepVideoTest {
    static final AtomicReference<String> lastBody = new AtomicReference<>();
    static final AtomicReference<String> lastKey = new AtomicReference<>();
    static final HttpServer fake;

    static {
        try {
            fake = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) { throw new IllegalStateException(e); }
        // mp4 머리(ftyp isom) + 채움 — 응답 모양: steps[].content[] 안의 video 조각
        byte[] mp4 = new byte[4096];
        byte[] head = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'};
        System.arraycopy(head, 0, mp4, 0, head.length);
        String res = Json.write(java.util.Map.of("id", "v1_test", "status", "completed", "steps", java.util.List.of(
                java.util.Map.of("type", "model_output", "content", java.util.List.of(
                        java.util.Map.of("type", "video", "mime_type", "video/mp4", "data", Base64.getEncoder().encodeToString(mp4)))))));
        fake.createContext("/v1beta/interactions", ex -> {
            lastBody.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            lastKey.set(ex.getRequestHeaders().getFirst("x-goog-api-key"));
            byte[] b = res.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(200, b.length);
            ex.getResponseBody().write(b);
            ex.close();
        });
        fake.start();
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("sotdam.video.base-url", () -> "http://127.0.0.1:" + fake.getAddress().getPort());
        r.add("sotdam.video.api-key", () -> "test-key");
    }

    @AfterAll
    static void stop() { fake.stop(0); }

    @LocalServerPort int port;
    @Autowired StepVideoService videos;
    @Autowired RecipeRepository recipes;

    @Test
    void makesStepVideoAndShowsItOnRecipe() throws Exception {
        var recipe = recipes.findBySlug("country-sourdough").orElseThrow();
        long id = recipe.getId();
        assertThat(videos.makeForRecipe(id, 1)).isEqualTo(1);

        assertThat(lastKey.get()).isEqualTo("test-key");
        JsonNode sent = Json.MAPPER.readTree(lastBody.get());
        assertThat(sent.path("model").asString()).isEqualTo("gemini-omni-1.2-flash");
        assertThat(sent.path("response_format").path("type").asString()).isEqualTo("video");
        assertThat(sent.toString()).contains(recipe.getTitle()).contains("no faces");

        var http = HttpClient.newHttpClient();
        var res = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/recipes/country-sourdough")).GET().build(), HttpResponse.BodyHandlers.ofString());
        JsonNode step1 = Json.MAPPER.readTree(res.body()).path("steps").get(0);
        String url = step1.path("loopVideoUrl").asString();
        assertThat(url).contains("/files/").endsWith(".mp4#ai");

        // 저장된 파일이 실제로 열린다(#ai 는 빼고)
        String path = URI.create(url.replace("#ai", "")).getPath();
        var file = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(file.statusCode()).isEqualTo(200);
        assertThat(file.body().length).isEqualTo(4096);

        // 이미 영상이 있는 단계는 다시 만들지 않는다 → 다음 단계
        assertThat(videos.makeForRecipe(id, 1)).isEqualTo(1);
        res = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/recipes/country-sourdough")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(Json.MAPPER.readTree(res.body()).path("steps").get(1).path("loopVideoUrl").asString()).endsWith("#ai");
        assertThat(videos.status().today()).isGreaterThanOrEqualTo(2);

        // 마스터 전용
        var anon = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/master/step-videos")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(anon.statusCode()).isIn(401, 403);
    }

    /** 냉장고털기 재료 고르기: 레시피에 많이 쓰인 재료가 수와 함께, 많은 순으로 */
    @Test
    void popularIngredients() throws Exception {
        var res = HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/ingredients/popular?size=10")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(res.statusCode()).isEqualTo(200);
        JsonNode list = Json.MAPPER.readTree(res.body());
        assertThat(list.size()).isBetween(1, 10);
        long prev = Long.MAX_VALUE;
        for (JsonNode i : list) {
            assertThat(i.path("slug").asString()).isNotBlank();
            assertThat(i.path("name").asString()).isNotBlank();
            assertThat(i.path("count").asLong()).isPositive().isLessThanOrEqualTo(prev);
            prev = i.path("count").asLong();
        }
    }
}
