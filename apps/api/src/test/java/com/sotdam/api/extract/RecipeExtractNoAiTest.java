package com.sotdam.api.extract;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;

/** AI 키 없이: 사진 · 영상은 적은 요리 이름으로 솥담 레시피 초안(횟수 안 셈), 이름이 없거나 손글씨면 안내 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:extractnoai;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.ai.anthropic-key=",
        "sotdam.ai.stt-key=",
        "sotdam.extract.ffmpeg=sotdam-no-such-ffmpeg",
        "sotdam.extract.ffprobe=sotdam-no-such-ffprobe",
        "sotdam.storage.dir=target/extract-noai-uploads"})
class RecipeExtractNoAiTest {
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
        BufferedImage img = new BufferedImage(32, 24, BufferedImage.TYPE_INT_RGB);
        var out = new ByteArrayOutputStream();
        ImageIO.write(img, "jpg", out);
        return out.toByteArray();
    }

    JsonNode waitDone(String token, String jobId) throws Exception {
        for (int i = 0; i < 100; i++) {
            Res r = call("GET", "/me/recipes/extract/jobs/" + jobId, token, null);
            String st = r.body().get("status").asText();
            if ("DONE".equals(st) || "FAILED".equals(st)) return r.body();
            Thread.sleep(100);
        }
        throw new AssertionError("작업이 끝나지 않음");
    }

    @Test
    void 사진과_영상은_요리_이름으로_솥담_레시피_초안을_만든다() throws Exception {
        String t = login("free@sotdam.dev");
        JsonNode usage = call("GET", "/ai/usage", t, null).body();
        assertThat(usage.get("aiReady").asBoolean()).isFalse();
        int before = usage.get("import").get("used").asInt();
        String id = multipart("/uploads", t, Map.of("purpose", "IMPORT_IMAGE"), "dish.jpg", jpeg()).body().get("id").asText();

        Res noName = call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of(id)));
        assertThat(noName.status()).isEqualTo(422);
        assertThat(noName.body().get("message").asText()).contains("요리 이름");
        Res written = call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of(id), "mode", "WRITTEN", "dishHint", "김치볶음밥"));
        assertThat(written.status()).isEqualTo(422);

        Res start = call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of(id), "dishHint", "김치볶음밥"));
        assertThat(start.status()).as(String.valueOf(start.body())).isEqualTo(202);
        JsonNode job = waitDone(t, start.body().get("id").asText());
        assertThat(job.get("status").asText()).as(String.valueOf(job)).isEqualTo("DONE");
        JsonNode r = job.get("result");
        assertThat(r.get("draft").get("title").asText()).isEqualTo("김치볶음밥");
        assertThat(r.get("draft").get("ingredients").size()).isGreaterThan(1);
        assertThat(r.get("ingredientMeta").get(0).get("evidence").asText()).isEqualTo("ESTIMATED");
        assertThat(r.get("nutrition").isNull()).isFalse();
        assertThat(r.get("warnings").toString()).contains("AI 없이");
        assertThat(call("GET", "/ai/usage", t, null).body().get("import").get("used").asInt()).as("횟수 안 셈").isEqualTo(before);

        Res none = call("POST", "/me/recipes/extract/photos", t, Map.of("uploadIds", List.of(id), "dishHint", "존재하지않는요리쿠쿠"));
        JsonNode failed = waitDone(t, none.body().get("id").asText());
        assertThat(failed.get("status").asText()).isEqualTo("FAILED");
        assertThat(failed.get("errorMessage").asText()).contains("찾지 못했어요");

        byte[] mp4 = new byte[64];
        System.arraycopy("\0\0\0\u0018ftypisom".getBytes(StandardCharsets.ISO_8859_1), 0, mp4, 0, 12);
        assertThat(multipart("/me/recipes/extract/video", t, Map.of(), "cook.mp4", mp4).status()).isEqualTo(422);
        Res v = multipart("/me/recipes/extract/video", t, Map.of("dishHint", "김치볶음밥"), "cook.mp4", mp4);
        assertThat(v.status()).as(String.valueOf(v.body())).isEqualTo(202);
        JsonNode vj = waitDone(t, v.body().get("id").asText());
        assertThat(vj.get("status").asText()).as(String.valueOf(vj)).isEqualTo("DONE");
        assertThat(vj.get("result").get("source").asText()).isEqualTo("VIDEO");
    }

    @Test
    void 브라우저가_받아_적은_말로_레시피를_만든다() throws Exception {
        String t = login("user@sotdam.dev");
        int before = call("GET", "/ai/usage", t, null).body().get("importVideo").get("used").asInt();
        Res start = call("POST", "/me/recipes/extract/transcript", t, Map.of("durationSeconds", 80, "segments", List.of(
                Map.of("start", 0, "end", 6, "text", "오늘은 김치볶음밥을 만들어 볼게요."),
                Map.of("start", 8, "end", 18, "text", "팬에 식용유 한 큰술 두르고 대파 반 대를 넣어서 볶아요."),
                Map.of("start", 31, "end", 40, "text", "김치 한 컵 넣고 3분 정도 더 볶아요."),
                Map.of("start", 58, "end", 66, "text", "밥 두 공기 넣고 잘 섞어 줍니다."))));
        assertThat(start.status()).as(String.valueOf(start.body())).isEqualTo(202);
        JsonNode job = waitDone(t, start.body().get("id").asText());
        assertThat(job.get("status").asText()).as(String.valueOf(job)).isEqualTo("DONE");
        JsonNode r = job.get("result");
        assertThat(r.get("draft").get("title").asText()).isEqualTo("김치볶음밥");
        assertThat(r.get("draft").get("ingredients").toString()).contains("식용유", "1큰술", "김치", "1컵", "밥", "2공기");
        assertThat(r.get("ingredientMeta").get(0).get("evidence").asText()).isEqualTo("SPOKEN");
        assertThat(r.get("counted").asBoolean()).isFalse();
        assertThat(r.get("warnings").toString()).contains("서버로 보내지 않았어요");
        assertThat(call("GET", "/ai/usage", t, null).body().get("importVideo").get("used").asInt()).as("기기 안 받아쓰기는 안 셈").isEqualTo(before);

        assertThat(call("POST", "/me/recipes/extract/transcript", t, Map.of("segments", List.of())).status()).isEqualTo(422);
        assertThat(call("POST", "/me/recipes/extract/transcript", t, Map.of("durationSeconds", 2000, "segments", List.of(Map.of("start", 0, "text", "물")))).status()).isEqualTo(422);
    }
}
