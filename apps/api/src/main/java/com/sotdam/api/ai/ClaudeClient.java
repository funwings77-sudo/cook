package com.sotdam.api.ai;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * Claude Messages API(POST /v1/messages)를 HTTP로 직접 부른다. 키(sotdam.ai.anthropic-key 또는 ANTHROPIC_API_KEY)가 없으면 꺼져 있고,
 * 호출하는 쪽은 규칙 엔진(RULES)으로 같은 응답 형태를 만든다.
 *  - 글: 작고 빠른 모델(기본 claude-haiku-5-5), 사진: 시각 입력 모델(기본 claude-opus-5-5, 거절 시 서버 쪽 대체 모델 사용)
 *  - 응답은 구조화 출력(output_config.format = json_schema)으로 JSON만 받는다.
 *  - 키·사용자 입력·응답 내용은 로그에 남기지 않는다(상태 코드만).
 */
@Component
public class ClaudeClient {
    private static final Logger log = LoggerFactory.getLogger(ClaudeClient.class);
    private static final String API_VERSION = "2026-10-21";
    private static final String FALLBACK_BETA = "server-side-fallback-2026-07-01";

    private final String apiKey;
    private final String baseUrl;
    private final String textModel;
    private final String visionModel;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public ClaudeClient(@Value("${sotdam.ai.anthropic-key:${ANTHROPIC_API_KEY:}}") String apiKey,
                        @Value("${sotdam.ai.base-url:https://api.anthropic.com}") String baseUrl,
                        @Value("${sotdam.ai.text-model:claude-haiku-5-5}") String textModel,
                        @Value("${sotdam.ai.vision-model:claude-opus-5-5}") String visionModel) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = baseUrl.replaceAll("/$", "");
        this.textModel = textModel;
        this.visionModel = visionModel;
    }

    public boolean enabled() { return !apiKey.isBlank(); }

    public record Image(String mediaType, byte[] bytes) {}

    /** 글만: 작은 모델 */
    public Optional<JsonNode> text(String system, String user, Map<String, Object> schema, int maxTokens) {
        return call(textModel, system, user, List.of(), schema, maxTokens, "low");
    }

    /** 사진 + 글: 시각 입력 모델 */
    public Optional<JsonNode> vision(String system, String user, List<Image> images, Map<String, Object> schema, int maxTokens) {
        return call(visionModel, system, user, images, schema, maxTokens, "medium");
    }

    /** 서버 쪽 거절 대체(fallbacks)를 받는 모델(Opus 5.5·Sonnet 5.5·Fable 계열). Haiku는 지원하지 않음 */
    private static boolean supportsFallbacks(String model) {
        return model.startsWith("claude-opus-5") || model.startsWith("claude-sonnet-5-5") || model.startsWith("claude-fable-5");
    }

    private Optional<JsonNode> call(String model, String system, String user, List<Image> images, Map<String, Object> schema, int maxTokens, String effort) {
        if (!enabled()) return Optional.empty();
        try {
            List<Map<String, Object>> content = new ArrayList<>();
            for (Image img : images)
                content.add(Map.of("type", "image", "source", Map.of("type", "base64", "media_type", img.mediaType(),
                        "data", Base64.getEncoder().encodeToString(img.bytes()))));
            content.add(Map.of("type", "text", "text", user));
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("model", model);
            body.put("max_tokens", maxTokens);
            body.put("system", system);
            body.put("messages", List.of(Map.of("role", "user", "content", content)));
            body.put("output_config", Map.of("effort", effort, "format", Map.of("type", "json_schema", "schema", schema)));
            boolean fallbacks = supportsFallbacks(model);
            if (fallbacks) body.put("fallbacks", "default");
            HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(baseUrl + "/v1/messages"))
                    .timeout(Duration.ofSeconds(images.isEmpty() ? 60 : 120))
                    .header("Content-Type", "application/json")
                    .header("x-api-key", apiKey)
                    .header("anthropic-version", API_VERSION);
            if (fallbacks) req.header("anthropic-beta", FALLBACK_BETA);
            HttpResponse<String> res = http.send(req.POST(HttpRequest.BodyPublishers.ofString(Json.write(body))).build(), HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 != 2) {
                log.warn("Claude API 호출 실패: status={}", res.statusCode());
                return Optional.empty();
            }
            JsonNode msg = Json.MAPPER.readTree(res.body());
            String stop = msg.path("stop_reason").asText("");
            if ("refusal".equals(stop) || "max_tokens".equals(stop)) {
                log.warn("Claude API 응답을 쓰지 않음: stop_reason={}", stop);
                return Optional.empty();
            }
            for (JsonNode block : msg.path("content")) {
                if ("text".equals(block.path("type").asText())) return Optional.of(Json.MAPPER.readTree(block.path("text").asText()));
            }
            return Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("Claude API 오류: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    // ───────── JSON 스키마 도우미(구조화 출력은 모든 객체에 additionalProperties:false·required 필요) ─────────
    public static Map<String, Object> obj(Map<String, Object> props) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("type", "object");
        m.put("properties", props);
        m.put("required", new ArrayList<>(props.keySet()));
        m.put("additionalProperties", false);
        return m;
    }

    public static Map<String, Object> str() { return Map.of("type", "string"); }
    public static Map<String, Object> integer() { return Map.of("type", "integer"); }
    public static Map<String, Object> arr(Map<String, Object> items) { return Map.of("type", "array", "items", items); }
    public static Map<String, Object> oneOf(String... values) { return Map.of("type", "string", "enum", List.of(values)); }
}
