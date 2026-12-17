package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.video.StepImageService;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** AI 조리 단계 그림: 가짜 그림 AI 가 준 png 를 저장해 사진 없는 단계의 imageUrl(#ai) 로 넣는다. 있는 사진은 건드리지 않는다. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class StepImageTest {
    static final AtomicReference<String> lastBody = new AtomicReference<>();
    static final AtomicReference<String> lastPath = new AtomicReference<>();
    static final AtomicInteger calls = new AtomicInteger();
    static final HttpServer fake;

    static {
        try {
            fake = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) { throw new IllegalStateException(e); }
        byte[] png = new byte[4096];
        byte[] head = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'};
        System.arraycopy(head, 0, png, 0, head.length);
        String res = Json.write(Map.of("candidates", List.of(Map.of("content", Map.of("parts", List.of(
                Map.of("text", "here"),
                Map.of("inlineData", Map.of("mimeType", "image/png", "data", Base64.getEncoder().encodeToString(png)))))))));
        fake.createContext("/v1beta/models", ex -> {
            calls.incrementAndGet();
            lastPath.set(ex.getRequestURI().getPath());
            lastBody.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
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
        r.add("sotdam.step-image.base-url", () -> "http://127.0.0.1:" + fake.getAddress().getPort());
        r.add("sotdam.step-image.api-key", () -> "test-key");
    }

    @AfterAll
    static void stop() { fake.stop(0); }

    @LocalServerPort int port;
    @Autowired StepImageService images;
    @Autowired RecipeRepository recipes;

    @Test
    void drawsMissingStepImagesOnly() throws Exception {
        var recipe = recipes.findBySlug("country-sourdough").orElseThrow();
        long id = recipe.getId();
        int missing = (int) recipe.getSteps().stream().filter(s -> s.imageUrl() == null || s.imageUrl().isBlank()).count();
        assertThat(missing).isPositive();
        var before = recipe.getSteps();

        assertThat(images.makeForRecipe(id, 100)).isEqualTo(missing);
        assertThat(lastPath.get()).isEqualTo("/v1beta/models/gemini-3.1-flash-image:generateContent");
        JsonNode sent = Json.MAPPER.readTree(lastBody.get());
        assertThat(sent.path("generationConfig").path("responseModalities").get(0).asString()).isEqualTo("IMAGE");
        assertThat(sent.toString()).contains(recipe.getTitle()).contains("no faces");

        var http = HttpClient.newHttpClient();
        var res = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/recipes/country-sourdough")).GET().build(), HttpResponse.BodyHandlers.ofString());
        JsonNode steps = Json.MAPPER.readTree(res.body()).path("steps");
        for (int i = 0; i < steps.size(); i++) {
            String url = steps.get(i).path("imageUrl").asString();
            String old = before.get(i).imageUrl();
            if (old == null || old.isBlank()) assertThat(url).contains("/files/").endsWith(".png#ai");
            else assertThat(url).isEqualTo(old); // 크리에이터 사진은 그대로
        }
        String path = URI.create(steps.get(steps.size() - 1).path("imageUrl").asString().replace("#ai", "")).getPath();
        var file = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(file.statusCode()).isEqualTo(200);

        // 다 있으면 다시 만들지 않는다
        int n = calls.get();
        assertThat(images.makeForRecipe(id, 100)).isZero();
        assertThat(calls.get()).isEqualTo(n);
        assertThat(images.status().today()).isGreaterThanOrEqualTo(missing);

        // 마스터 전용
        var anon = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/master/step-images")).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(anon.statusCode()).isIn(401, 403);
    }
}
