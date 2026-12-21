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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import java.nio.file.Path;
import java.util.Optional;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;

/** AI 키 없이 영상 받아쓰기(ffmpeg · 받아쓰기는 가짜): 말에서 재료 · 분량 · 순서를 규칙으로 나누고 영상 횟수를 센다 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:extractspeech;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.ai.anthropic-key=",
        "sotdam.ai.stt-key=",
        "sotdam.extract.ffmpeg=sotdam-no-such-ffmpeg",
        "sotdam.extract.ffprobe=sotdam-no-such-ffprobe",
        "sotdam.storage.dir=target/extract-speech-uploads"})
class RecipeExtractSpeechTest {
    @MockitoBean MediaTools media;
    @MockitoBean Transcriber transcriber;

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
    void 영상_속_말로_레시피를_만든다() throws Exception {
        when(media.available()).thenReturn(true);
        when(transcriber.enabled()).thenReturn(true);
        when(media.probe(any())).thenReturn(new MediaTools.Probe(95, true, true));
        when(media.audio(any(), any())).thenAnswer(a -> ((Path) a.getArgument(1)).resolve("audio.mp3"));
        when(transcriber.transcribe(any())).thenReturn(Optional.of(new Transcriber.Transcript("ko", List.of(
                new Transcriber.Segment(0, 6, "오늘은 김치볶음밥을 만들어 볼게요. 두 사람 먹을 거예요."),
                new Transcriber.Segment(8, 18, "팬에 식용유 한 큰술 두르고 대파 반 대를 넣어서 볶아요."),
                new Transcriber.Segment(31, 40, "김치 한 컵 넣고 3분 정도 더 볶아요."),
                new Transcriber.Segment(58, 66, "밥 두 공기 넣고 잘 섞어 줍니다."),
                new Transcriber.Segment(70, 80, "불을 끄고 참기름 한 작은술 둘러서 완성이에요.")))));

        String t = login("free@sotdam.dev");
        JsonNode usage = call("GET", "/ai/usage", t, null).body();
        assertThat(usage.get("aiReady").asBoolean()).isFalse();
        assertThat(usage.get("speechReady").asBoolean()).isTrue();
        int before = usage.get("importVideo").get("used").asInt();

        byte[] mp4 = new byte[64];
        System.arraycopy("\0\0\0\u0018ftypisom".getBytes(StandardCharsets.ISO_8859_1), 0, mp4, 0, 12);
        Res v = multipart("/me/recipes/extract/video", t, Map.of(), "cook.mp4", mp4);
        assertThat(v.status()).as(String.valueOf(v.body())).isEqualTo(202);
        JsonNode job = waitDone(t, v.body().get("id").asText());
        assertThat(job.get("status").asText()).as(String.valueOf(job)).isEqualTo("DONE");
        JsonNode r = job.get("result");
        JsonNode d = r.get("draft");
        assertThat(d.get("title").asText()).isEqualTo("김치볶음밥");
        assertThat(d.get("servings").asInt()).isEqualTo(2);
        assertThat(d.get("ingredients").toString()).contains("식용유", "1큰술", "대파", "1/2대", "김치", "1컵", "밥", "2공기", "참기름", "1작은술");
        assertThat(d.get("steps").size()).isGreaterThanOrEqualTo(4);
        assertThat(r.get("ingredientMeta").get(0).get("evidence").asText()).isEqualTo("SPOKEN");
        assertThat(r.get("stepMeta").get(0).get("startSecond").asInt()).isEqualTo(8);
        assertThat(r.get("video").get("transcribed").asBoolean()).isTrue();
        assertThat(r.get("nutrition").isNull()).isFalse();
        assertThat(call("GET", "/ai/usage", t, null).body().get("importVideo").get("used").asInt()).as("받아쓰기는 셈").isEqualTo(before + 1);

        when(transcriber.transcribe(any())).thenReturn(Optional.empty());
        Res none = multipart("/me/recipes/extract/video", t, Map.of(), "cook.mp4", mp4);
        JsonNode failed = waitDone(t, none.body().get("id").asText());
        assertThat(failed.get("status").asText()).isEqualTo("FAILED");
        assertThat(failed.get("errorMessage").asText()).contains("요리 이름");
    }
}
