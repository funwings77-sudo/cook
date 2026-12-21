package com.sotdam.api.extract;

import com.sotdam.api.common.Json;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * 영상 속 말 받아 적기(시각 포함). Claude 는 소리를 듣지 못해, 음성 인식 API(POST /v1/audio/transcriptions · verbose_json 구간)를 쓴다.
 * 키(sotdam.ai.stt-key 또는 OPENAI_API_KEY)가 없으면 꺼지고, 영상은 장면만으로 읽는다(분량 정확도가 떨어진다).
 * 같은 모양의 API 를 주는 다른 서버(직접 띄운 whisper 등)는 sotdam.ai.stt-base-url · stt-model 로 바꾼다.
 * 소리 파일·받아 적은 글은 로그에 남기지 않는다.
 */
@Component
public class Transcriber {
    private static final Logger log = LoggerFactory.getLogger(Transcriber.class);

    private final String key;
    private final String baseUrl;
    private final String model;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public Transcriber(@Value("${sotdam.ai.stt-key:${OPENAI_API_KEY:}}") String key,
                       @Value("${sotdam.ai.stt-base-url:https://api.openai.com}") String baseUrl,
                       @Value("${sotdam.ai.stt-model:whisper-1}") String model) {
        this.key = key == null ? "" : key.trim();
        this.baseUrl = baseUrl.replaceAll("/$", "");
        this.model = model;
    }

    public boolean enabled() { return !key.isBlank(); }

    /** 음성 인식 힌트: 요리 낱말(계량 · 양념 · 불 세기)을 미리 알려 주면 분량 숫자와 단위를 덜 틀린다 */
    static final String HINT = "요리 레시피 영상입니다. 큰술, 작은술, 티스푼, 밥숟가락, 컵, 종이컵, 그램, 밀리리터, 꼬집, 한 줌, "
            + "진간장, 국간장, 양조간장, 고춧가루, 고추장, 된장, 다진 마늘, 참기름, 들기름, 올리고당, 물엿, 맛술, 액젓, 센불, 중불, 중약불, 약불.";

    public record Segment(double start, double end, String text) {}

    public record Transcript(String language, List<Segment> segments) {
        public boolean isEmpty() { return segments.isEmpty(); }
    }

    public Optional<Transcript> transcribe(Path audio) {
        if (!enabled() || audio == null) return Optional.empty();
        try {
            String boundary = "----sotdam" + UUID.randomUUID().toString().replace("-", "");
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            field(body, boundary, "model", model);
            field(body, boundary, "response_format", "verbose_json");
            field(body, boundary, "timestamp_granularities[]", "segment");
            field(body, boundary, "prompt", HINT);
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"audio.mp3\"\r\nContent-Type: audio/mpeg\r\n\r\n").getBytes(StandardCharsets.UTF_8));
            body.write(Files.readAllBytes(audio));
            body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl + "/v1/audio/transcriptions"))
                    .timeout(Duration.ofSeconds(180))
                    .header("Authorization", "Bearer " + key)
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray())).build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 != 2) {
                log.warn("음성 인식 실패: status={}", res.statusCode());
                return Optional.empty();
            }
            return Optional.of(parse(Json.MAPPER.readTree(res.body())));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("음성 인식 오류: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    /** verbose_json → 구간. 구간이 없으면 글 전체를 0초 구간 하나로 */
    static Transcript parse(JsonNode n) {
        List<Segment> segs = new ArrayList<>();
        for (JsonNode s : n.path("segments")) {
            String t = s.path("text").asText("").trim();
            if (!t.isEmpty()) segs.add(new Segment(s.path("start").asDouble(0), s.path("end").asDouble(0), t));
        }
        if (segs.isEmpty()) {
            String t = n.path("text").asText("").trim();
            if (!t.isEmpty()) segs.add(new Segment(0, 0, t));
        }
        return new Transcript(n.path("language").asText(""), segs);
    }

    /** AI 에게 줄 글: "[0:12] 양파 반 개를 채 썰어요" 줄들(너무 길면 자른다) */
    public static String asText(Transcript t, int maxChars) {
        StringBuilder sb = new StringBuilder();
        for (Segment s : t.segments()) {
            String line = "[" + FrameSelector.clock(s.start()) + "] " + s.text() + "\n";
            if (sb.length() + line.length() > maxChars) { sb.append("…(뒷부분 생략)\n"); break; }
            sb.append(line);
        }
        return sb.toString();
    }

    private static void field(ByteArrayOutputStream out, String boundary, String name, String value) throws IOException {
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n" + value + "\r\n").getBytes(StandardCharsets.UTF_8));
    }
}
