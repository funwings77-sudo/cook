package com.sotdam.api.extract;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sun.net.httpserver.HttpServer;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * 사진으로 레시피 추출 — 실제 HTTP · 가짜 Claude 서버(관찰 · 레시피 응답을 돌려줌)로 처음부터 끝까지.
 * 올리기 → 작업 시작(202) → 진행 묻기 → 결과(근거 · 후보 · 경고) → 요리 이름 고쳐 다시(횟수 안 셈) · 권한 · 영상(ffmpeg 없음 → 503)
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:extractflow;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.ai.anthropic-key=test-key",
        "sotdam.ai.stt-key=",
        "sotdam.extract.ffmpeg=sotdam-no-such-ffmpeg",
        "sotdam.extract.ffprobe=sotdam-no-such-ffprobe",
        "sotdam.storage.dir=target/extract-test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class RecipeExtractFlowTest {
    static final AtomicInteger observeCalls = new AtomicInteger();
    static final AtomicInteger recipeCalls = new AtomicInteger();
    static final AtomicInteger refineCalls = new AtomicInteger();
    static volatile String lastRecipeRequest = "";
    static final HttpServer fake = startFake();

    static final String OBSERVE = """
            {"kind":"DISH","quality":"GOOD","imageNotes":["빨간 국물의 찌개"],"writtenText":"",
             "dishCandidates":[{"name":"김치찌개","confidence":72,"reason":"붉은 국물과 김치"},{"name":"부대찌개","confidence":20,"reason":"햄이 조금 보임"}],
             "cuisine":"한국","visibleIngredients":[{"name":"김치","form":"한입 크기","amountHint":"한 컵"},{"name":"두부","form":"깍둑썰기 약 2cm","amountHint":"반 모"}],
             "cookingMarks":["국물이 탁하고 기름이 뜸 — 김치를 먼저 볶음"],"seasoningClues":["고춧가루 붉은 기름"],"servings":2,"vessel":"뚝배기 지름 16cm"}""";
    static final String RECIPE = """
            {"title":"된장찌개","summary":"두부와 김치를 넣은 찌개","servings":2,"minutes":25,"category":"COOKING",
             "ingredients":[{"name":"김치","amount":"1컵","grams":150,"evidence":"SEEN","note":"한입 크기"},
                            {"name":"두부","amount":"1/2모","grams":150,"evidence":"SEEN","note":"깍둑썰기 약 2cm"},
                            {"name":"고춧가루","amount":"1큰술","grams":0,"evidence":"ESTIMATED","note":""}],
             "steps":[{"text":"김치를 참기름에 중불로 3분 볶아요","timerSeconds":0,"evidence":"SEEN"},
                      {"text":"물 2컵을 붓고 10분 끓여요","timerSeconds":600,"evidence":"ESTIMATED"},
                      {"text":"두부를 넣고 3분 더 끓여요","timerSeconds":180,"evidence":"SEEN"}],
             "tips":["김치가 덜 익었으면 설탕을 조금"],"confidence":75}""";

    /** 솥담에 없는 요리 이름(시드 레시피와 겹치지 않게) */
    static final String NOVEL = "은하별빛조림";
    static final String REFINE = """
            {"title":"은하별빛조림","summary":"정밀 정리","servings":2,"minutes":30,"category":"COOKING",
             "method":{"style":"센 불에 볶아 향을 낸 뒤 자작하게 졸임","techniques":["김치를 기름에 볶아 신맛 날리기"],"heatProfile":"센 불 3분 → 중약불 15분",
                       "keyPoints":["김치 국물로 간 맞추기"],"equipment":["뚝배기"]},
             "ingredients":[{"name":"김치","amount":"1컵","grams":150,"prep":"2cm 폭으로 썰기","evidence":"SEEN","atSecond":-1,"note":""},
                            {"name":"두부","amount":"1/2모","grams":150,"prep":"2cm 깍둑썰기","evidence":"TEXT","atSecond":-1,"note":""},
                            {"name":"고춧가루","amount":"1큰술","grams":7,"prep":"","evidence":"SEEN","atSecond":-1,"note":""},
                            {"name":"버터","amount":"10g","grams":10,"prep":"","evidence":"SEEN","atSecond":-1,"note":""}],
             "steps":[{"text":"김치를 참기름에 센 불로 3분 볶아요","timerSeconds":180,"heat":"HIGH","cue":"김치 가장자리가 투명해지고 지글거림","startSecond":-1,"evidence":"SEEN"},
                      {"text":"물 2컵을 붓고 중약불로 15분 졸여요","timerSeconds":900,"heat":"MEDIUM_LOW","cue":"국물이 절반으로 줄어듦","startSecond":-1,"evidence":"ESTIMATED"},
                      {"text":"두부를 넣고 3분 더 끓여요","timerSeconds":180,"heat":"MEDIUM","cue":"두부 속까지 뜨거움","startSecond":-1,"evidence":"SEEN"}],
             "tips":["간은 마지막에"],"confidence":80}""";

    static HttpServer startFake() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            s.createContext("/v1/messages", ex -> {
                String req = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                boolean observe = req.contains("\"writtenText\"") && req.contains("\"visibleIngredients\"");
                boolean refine = req.contains("\"heatProfile\"");
                String text;
                if (observe) { observeCalls.incrementAndGet(); text = OBSERVE; }
                else if (refine) { refineCalls.incrementAndGet(); text = REFINE; }
                else {
                    recipeCalls.incrementAndGet(); lastRecipeRequest = req;
                    text = req.contains(NOVEL) ? RECIPE.replace("\"title\":\"된장찌개\"", "\"title\":\"" + NOVEL + "\"") : RECIPE;
                }
                byte[] body = Json.write(Map.of("type", "message", "role", "assistant", "stop_reason", "end_turn",
                        "content", List.of(Map.of("type", "text", "text", text)))).getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(200, body.length);
                ex.getResponseBody().write(body);
                ex.close();
            });
            s.start();
            return s;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("sotdam.ai.base-url", () -> "http://127.0.0.1:" + fake.getAddress().getPort());
    }

    @AfterAll
    static void stop() { fake.stop(0); }

    @LocalServerPort int port;
    final HttpClient http = HttpClient.newHttpClient();

    record Res(int status, JsonNode body) {}

    Res call(String method, String path, String token, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()));
    }

    Res multipart(String path, String token, Map<String, String> fields, String fileName, byte[] bytes) throws Exception {
        String boundary = "----sotdam" + UUID.randomUUID();
        var out = new ByteArrayOutputStream();
        for (var f : fields.entrySet())
            out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + f.getKey() + "\"\r\n\r\n" + f.getValue() + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + fileName + "\"\r\nContent-Type: application/octet-stream\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(bytes);
        out.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary).header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray())).build();
        HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()));
    }

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText();
    }

    static byte[] jpeg() throws Exception {
        BufferedImage img = new BufferedImage(64, 48, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < 64; x++) for (int y = 0; y < 48; y++) img.setRGB(x, y, (x * 4) << 16 | (y * 5) << 8);
        var out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        return out.toByteArray();
    }

    JsonNode waitDone(String token, String jobId) throws Exception {
        for (int i = 0; i < 100; i++) {
            Res r = call("GET", "/me/recipes/extract/jobs/" + jobId, token, null);
            assertThat(r.status()).isEqualTo(200);
            String st = r.body().get("status").asText();
            if ("DONE".equals(st) || "FAILED".equals(st)) return r.body();
            Thread.sleep(100);
        }
        throw new AssertionError("작업이 끝나지 않음");
    }

    static String uploadId;

    @Test @Order(1)
    void 요리_사진으로_레시피를_만들고_근거를_붙인다() throws Exception {
        String t = login("free@sotdam.dev");
        int before = call("GET", "/ai/usage", t, null).body().get("import").get("used").asInt();
        Res up = multipart("/uploads", t, Map.of("purpose", "IMPORT_IMAGE"), "dish.jpg", jpeg());
        assertThat(up.status()).as(String.valueOf(up.body())).isEqualTo(200);
        uploadId = up.body().get("id").asText();

        Res start = call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of(uploadId)));
        assertThat(start.status()).as(String.valueOf(start.body())).isEqualTo(202);
        JsonNode job = waitDone(t, start.body().get("id").asText());
        assertThat(job.get("status").asText()).as(String.valueOf(job)).isEqualTo("DONE");
        JsonNode r = job.get("result");
        assertThat(r.get("source").asText()).isEqualTo("PHOTO");
        assertThat(r.get("kind").asText()).isEqualTo("DISH");
        assertThat(r.get("draft").get("title").asText()).isEqualTo("된장찌개");
        assertThat(r.get("draft").get("ingredients")).hasSize(3);
        assertThat(r.get("ingredientMeta").get(2).get("evidence").asText()).isEqualTo("ESTIMATED");
        assertThat(r.get("ingredientMeta").get(0).get("evidence").asText()).isEqualTo("SEEN");
        assertThat(r.get("candidates").get(0).get("name").asText()).isEqualTo("김치찌개");
        assertThat(r.get("similar").get(0).get("title").asText()).isEqualTo("된장찌개");
        assertThat(r.get("observations").toString()).contains("두부 · 깍둑썰기");
        assertThat(r.get("warnings").toString()).contains("사진에 보이지 않는 재료는");
        assertThat(r.get("canRetryWithHint").asBoolean()).isTrue();
        assertThat(r.get("counted").asBoolean()).isTrue();
        assertThat(r.get("novel").asBoolean()).as("시드에 된장찌개가 있어 정밀 정리 없음").isFalse();
        assertThat(refineCalls.get()).isZero();
        assertThat(r.get("confidence").asInt()).isBetween(1, 99);
        assertThat(r.get("ingredientMeta").get(0).has("matchedSlug")).isTrue();
        // 영양 추정: 사전과 이어진 재료로 계산(그램이 0인 고춧가루도 '1큰술'을 그램으로 바꿔 넣는다)
        if (!r.get("ingredientMeta").get(0).get("matchedSlug").isNull()) {
            JsonNode n = r.get("nutrition");
            assertThat(n.isNull()).as(String.valueOf(r)).isFalse();
            assertThat(n.get("coverage").asInt()).isEqualTo(100);
            assertThat(n.get("perServing").get("kcal").asDouble()).isPositive();
            assertThat(n.get("total").get("kcal").asDouble()).isGreaterThan(n.get("perServing").get("kcal").asDouble());
        }
        assertThat(observeCalls.get()).isEqualTo(1);
        assertThat(recipeCalls.get()).isEqualTo(1);
        assertThat(call("GET", "/ai/usage", t, null).body().get("import").get("used").asInt()).isEqualTo(before + 1);
    }

    @Test @Order(2)
    void 요리_이름을_고쳐_다시_만들면_관찰은_다시_하지_않고_횟수도_세지_않는다() throws Exception {
        String t = login("free@sotdam.dev");
        int before = call("GET", "/ai/usage", t, null).body().get("import").get("used").asInt();
        Res start = call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of(uploadId), "dishHint", "부대찌개"));
        assertThat(start.status()).isEqualTo(202);
        JsonNode r = waitDone(t, start.body().get("id").asText()).get("result");
        assertThat(r.get("counted").asBoolean()).isFalse();
        assertThat(observeCalls.get()).isEqualTo(1);
        assertThat(recipeCalls.get()).isEqualTo(2);
        assertThat(lastRecipeRequest).contains("부대찌개");
        assertThat(call("GET", "/ai/usage", t, null).body().get("import").get("used").asInt()).isEqualTo(before);
    }

    @Test @Order(3)
    void 솥담에_없는_요리는_재료와_조리방식을_한번_더_정밀하게_정리한다() throws Exception {
        String t = login("free@sotdam.dev");
        int refineBefore = refineCalls.get();
        Res start = call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of(uploadId), "dishHint", NOVEL));
        assertThat(start.status()).isEqualTo(202);
        JsonNode r = waitDone(t, start.body().get("id").asText()).get("result");
        assertThat(refineCalls.get()).isEqualTo(refineBefore + 1);
        assertThat(r.get("novel").asBoolean()).isTrue();
        assertThat(r.get("similar")).isEmpty();
        assertThat(r.get("method").get("style").asText()).contains("졸임");
        assertThat(r.get("method").get("heatProfile").asText()).contains("→");
        assertThat(r.get("draft").get("ingredients")).hasSize(4);
        assertThat(r.get("draft").get("ingredients").get(0).get("note").asText()).isEqualTo("2cm 폭으로 썰기");   // 손질 · 썰기
        assertThat(r.get("ingredientMeta").get(1).get("evidence").asText()).isEqualTo("SEEN");       // 정밀 정리가 근거를 올리지 못함(1차 SEEN)
        assertThat(r.get("ingredientMeta").get(2).get("evidence").asText()).isEqualTo("ESTIMATED");  // 1차 추정 그대로
        assertThat(r.get("ingredientMeta").get(3).get("evidence").asText()).isEqualTo("ESTIMATED");  // 새로 더한 재료는 추정
        assertThat(r.get("stepMeta").get(0).get("heat").asText()).isEqualTo("HIGH");
        assertThat(r.get("stepMeta").get(1).get("cue").asText()).contains("절반");
        assertThat(r.get("warnings").toString()).contains("솥담에 없는 요리라");
        assertThat(r.get("counted").asBoolean()).isFalse(); // 같은 사진 · 1시간 안 → 정밀 정리까지 해도 횟수는 그대로
    }

    @Test @Order(4)
    void 남의_사진_작업은_쓸_수도_볼_수도_없다() throws Exception {
        String owner = login("free@sotdam.dev");
        String other = login("user@sotdam.dev");
        assertThat(call("POST", "/me/recipes/extract/photos", other, Map.of("uploadIds", List.of(uploadId))).status()).isEqualTo(403);
        Res start = call("POST", "/me/recipes/extract/photos", owner, Map.of("uploadIds", List.of(uploadId), "mode", "WRITTEN"));
        assertThat(start.status()).isEqualTo(202);
        String id = start.body().get("id").asText();
        assertThat(call("GET", "/me/recipes/extract/jobs/" + id, other, null).status()).isEqualTo(404);
        waitDone(owner, id);
        assertThat(call("POST", "/me/recipes/extract/photos", null, Map.of("uploadIds", List.of(uploadId))).status()).isEqualTo(401);
    }

    @Test @Order(5)
    void 입력_검사() throws Exception {
        String t = login("free@sotdam.dev");
        assertThat(call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of())).status()).isEqualTo(422);
        assertThat(call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of("a", "b", "c", "d", "e"))).status()).isEqualTo(422);
        assertThat(call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of("nope"))).status()).isEqualTo(404);
        assertThat(call("GET", "/me/recipes/extract/jobs/nope", t, null).status()).isEqualTo(404);
        assertThat(call("POST", "/me/recipes/extract/link", t, Map.of("url", "https://blog.example.com/recipe")).status()).isEqualTo(422);
    }

    @Test @Order(6)
    void 영상은_ffmpeg가_없으면_503_이고_사용량에_영상_한도가_보인다() throws Exception {
        String t = login("free@sotdam.dev");
        byte[] mp4 = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 0, 0, 0, 0, 0, 0};
        Res r = multipart("/me/recipes/extract/video", t, Map.of(), "cook.mp4", mp4);
        assertThat(r.status()).isEqualTo(503);
        assertThat(r.body().get("code").asText()).isEqualTo("AI_UNAVAILABLE");
        JsonNode u = call("GET", "/ai/usage", t, null).body();
        assertThat(u.get("importVideo").get("limit").asInt()).isEqualTo(2);
        assertThat(u.get("importVideo").get("used").asInt()).isZero();
    }
}
