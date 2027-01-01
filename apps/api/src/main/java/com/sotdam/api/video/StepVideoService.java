package com.sotdam.api.video;

import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeIndex;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.upload.StorageService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

/**
 * 조리 단계 영상(AI): 단계 사진(없으면 레시피 표지)과 단계 글로 짧은 영상을 만들어 단계의 loopVideoUrl 에 넣는다.
 * 요리 화면 · 숏폼은 loopVideoUrl 이 있으면 이미 영상을 튼다.
 *
 * - 영상 AI: Google Gemini API 의 영상 모델(기본 gemini-omni-1.2-flash · Veo 는 Gemini API 에서 2026-10-22 종료).
 * - 미리 만들어 둔다: 하루 한도(SOTDAM_VIDEO_DAILY_LIMIT, 기본 0 = 끔) 안에서 인기 레시피부터 차례로, 새벽에 조금씩.
 *   마스터는 레시피 하나를 골라 바로 만들 수도 있다(POST /master/recipes/{id}/step-videos).
 * - 키(GEMINI_API_KEY)가 없으면 아무것도 하지 않는다. 비용은 영상 길이(초)만큼 들어 한도로 막는다.
 * - 만든 영상은 SynthID 워터마크가 들어간 AI 영상이다(화면에 'AI 영상' 표시).
 */
@Service
public class StepVideoService {
    private static final Logger log = LoggerFactory.getLogger(StepVideoService.class);
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    /** 서버가 만든 파일의 주인(사람이 아님) */
    private static final long SYSTEM_OWNER = 0L;

    private final RecipeRepository recipes;
    private final RecipeIndex index;
    private final StorageService storage;
    private final StorageService.Files_ files;
    private final TransactionTemplate tx;
    private final String apiKey;
    private final String baseUrl;
    private final String model;
    private final int dailyLimit;
    private final String duration;
    private final String resolution;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).followRedirects(HttpClient.Redirect.NORMAL).build();
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "step-video"); t.setDaemon(true); return t; });
    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicInteger made = new AtomicInteger();
    private final AtomicInteger failed = new AtomicInteger();
    private volatile String lastError;

    public StepVideoService(RecipeRepository recipes, RecipeIndex index, StorageService storage, StorageService.Files_ files, TransactionTemplate tx,
                            @Value("${sotdam.video.api-key:${GEMINI_API_KEY:}}") String apiKey,
                            @Value("${sotdam.video.base-url:https://generativelanguage.googleapis.com}") String baseUrl,
                            @Value("${sotdam.video.model:${SOTDAM_VIDEO_MODEL:gemini-omni-1.2-flash}}") String model,
                            @Value("${sotdam.video.daily-limit:${SOTDAM_VIDEO_DAILY_LIMIT:0}}") int dailyLimit,
                            @Value("${sotdam.video.duration:6s}") String duration,
                            @Value("${sotdam.video.resolution:720p}") String resolution) {
        this.recipes = recipes; this.index = index; this.storage = storage; this.files = files; this.tx = tx;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = baseUrl.replaceAll("/$", "");
        this.model = model; this.dailyLimit = Math.max(0, dailyLimit); this.duration = duration; this.resolution = resolution;
    }

    public boolean enabled() { return !apiKey.isEmpty(); }

    public record Status(boolean enabled, String model, int dailyLimit, long today, boolean running, int made, int failed, String lastError) {}

    public Status status() {
        return new Status(enabled(), model, dailyLimit, todayCount(), running.get(), made.get(), failed.get(), lastError);
    }

    /** 오늘(한국 시간) 만든 단계 영상 수 — 서버를 다시 켜도 한도가 이어지게 파일 기록으로 센다 */
    long todayCount() {
        var since = LocalDate.now(KST).atStartOfDay(KST).toInstant();
        return files.countByPurposeAndCreatedAtAfter("STEP_VIDEO", since);
    }

    /** 마스터: 레시피 하나의 영상 없는 단계를 바로 만든다(뒤에서). 하루 한도는 그대로 지킨다(0 이면 한 레시피분만 허용) */
    public boolean startRecipe(long recipeId) {
        if (!enabled() || !running.compareAndSet(false, true)) return false;
        worker.submit(() -> {
            try { makeForRecipe(recipeId, dailyLimit > 0 ? Math.max(0, dailyLimit - (int) todayCount()) : 12); }
            finally { running.set(false); }
        });
        return true;
    }

    /** 새벽 3시 10분: 하루 한도 안에서 인기 레시피부터 영상 없는 단계를 만든다 */
    @Scheduled(cron = "0 10 3 * * *", zone = "Asia/Seoul")
    public void nightly() {
        if (!enabled() || dailyLimit <= 0 || !running.compareAndSet(false, true)) return;
        worker.submit(() -> {
            try {
                int left = dailyLimit - (int) todayCount();
                List<RecipeIndex.Row> rows = new ArrayList<>(index.published().stream().filter(r -> !r.untranslated()).toList()); // 번역 안 한 원문 레시피에는 만들지 않는다(비용)
                rows.sort(Comparator.comparingInt(RecipeIndex.Row::ratingCount).reversed().thenComparing(Comparator.comparingDouble(RecipeIndex.Row::rating).reversed()));
                for (RecipeIndex.Row row : rows) {
                    if (left <= 0) break;
                    if (row.adultOnly()) continue;
                    left -= makeForRecipe(row.id(), left);
                }
            } catch (RuntimeException e) {
                log.warn("단계 영상 새벽 작업 실패: {}", e.toString());
            } finally { running.set(false); }
        });
    }

    /** 레시피 하나: 영상 없는 단계를 max 개까지 만든다. 만든 수를 돌려준다 */
    public int makeForRecipe(long recipeId, int max) {
        Recipe r = recipes.findById(recipeId).orElse(null);
        if (r == null || max <= 0) return 0;
        int n = 0;
        for (RecipeDtos.Step s : List.copyOf(r.getSteps())) {
            if (n >= max) break;
            if (s.loopVideoUrl() != null && !s.loopVideoUrl().isBlank()) continue;
            String image = s.imageUrl() != null && !s.imageUrl().isBlank() ? s.imageUrl() : r.getCoverUrl();
            try {
                byte[] mp4 = generate(prompt(r.getTitle(), s.text()), image);
                var stored = storage.storeGenerated(SYSTEM_OWNER, "STEP_VIDEO", mp4);
                // "#ai": 화면이 'AI 영상' 표시를 붙이는 표지(크리에이터가 올린 영상과 구분 · 불러올 때는 무시된다)
                setVideo(recipeId, s.order(), stored.url() + "#ai");
                made.incrementAndGet();
                n++;
            } catch (Exception e) {
                failed.incrementAndGet();
                lastError = e.getMessage();
                log.warn("단계 영상 만들기 실패(레시피 {} · {}단계): {}", recipeId, s.order(), e.toString());
                // 같은 원인(키 · 한도 · 정책)이면 다음 단계도 실패하므로 이 레시피는 멈춘다
                break;
            }
        }
        return n;
    }

    private void setVideo(long recipeId, int order, String url) {
        tx.executeWithoutResult(st -> recipes.findById(recipeId).ifPresent(r -> {
            List<RecipeDtos.Step> next = new ArrayList<>();
            for (RecipeDtos.Step s : r.getSteps())
                next.add(s.order() == order ? new RecipeDtos.Step(s.order(), s.text(), s.needs(), s.timerSeconds(), s.timerLabel(), s.safety(), url, s.imageUrl()) : s);
            r.setSteps(next);
            recipes.save(r);
        }));
    }

    /** 사람 얼굴 · 글자 · 상표 없이, 손과 음식만 보이는 짧은 조리 장면 */
    static String prompt(String title, String stepText) {
        return "Realistic close-up cooking footage for one recipe step. Dish: \"" + title + "\". Step (Korean): \"" + stepText + "\". "
                + "Show only hands, utensils and the food being prepared in a home kitchen; no faces, no people's bodies beyond hands, "
                + "no text, captions, subtitles, logos or brand names. Use the photo only as a reference for the dish's look; "
                + "do not show the photo itself. Steady 45-degree shot, soft natural light, smooth gentle motion that loops well.";
    }

    /** Gemini API 영상 생성(응답에 mp4 가 base64 로 들어온다). 몇 분 걸릴 수 있다 */
    byte[] generate(String prompt, String imageUrl) throws Exception {
        List<Object> input = new ArrayList<>();
        Optional<Image> img = imageUrl == null ? Optional.empty() : fetchImage(imageUrl);
        img.ifPresent(i -> input.add(Map.of("type", "image", "data", Base64.getEncoder().encodeToString(i.bytes()), "mime_type", i.type())));
        input.add(Map.of("type", "text", "text", prompt));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("input", input);
        body.put("response_format", Map.of("type", "video", "aspect_ratio", "16:9", "resolution", resolution, "duration", duration));
        HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl + "/v1beta/interactions"))
                .timeout(Duration.ofMinutes(10))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(Json.write(body))).build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() / 100 != 2) throw new IllegalStateException("영상 AI 응답 " + res.statusCode() + ": " + trim(res.body()));
        JsonNode root = Json.MAPPER.readTree(res.body());
        String data = findVideo(root);
        if (data == null) throw new IllegalStateException("영상 AI 응답에 영상이 없어요(상태: " + root.path("status").asString("?") + ")");
        byte[] mp4 = Base64.getDecoder().decode(data);
        if (mp4.length < 1024) throw new IllegalStateException("영상이 너무 작아요");
        return mp4;
    }

    /** 응답 어디에 있든 mime_type 이 video/* 인 조각의 data 를 찾는다(steps[].content[] 등) */
    static String findVideo(JsonNode n) {
        if (n == null) return null;
        if (n.isObject()) {
            String mime = n.path("mime_type").asString("");
            if (mime.isEmpty()) mime = n.path("mimeType").asString("");
            if (mime.startsWith("video/") && n.path("data").isString()) return n.path("data").asString();
            for (var e : n.properties()) { String v = findVideo(e.getValue()); if (v != null) return v; }
        } else if (n.isArray()) {
            for (JsonNode c : n) { String v = findVideo(c); if (v != null) return v; }
        }
        return null;
    }

    record Image(byte[] bytes, String type) {}

    private Optional<Image> fetchImage(String url) {
        try {
            url = url.replaceFirst("#.*$", ""); // AI 단계 그림의 "#ai" 표지는 뺀다
            if (!url.startsWith("http://") && !url.startsWith("https://")) return Optional.empty();
            HttpResponse<byte[]> res = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
            if (res.statusCode() / 100 != 2 || res.body().length == 0 || res.body().length > 8 * 1024 * 1024) return Optional.empty();
            byte[] b = res.body();
            boolean jpg = b.length > 3 && (b[0] & 0xff) == 0xFF && (b[1] & 0xff) == 0xD8;
            boolean png = b.length > 4 && (b[0] & 0xff) == 0x89 && b[1] == 'P';
            return jpg ? Optional.of(new Image(b, "image/jpeg")) : png ? Optional.of(new Image(b, "image/png")) : Optional.empty();
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private static String trim(String s) { return s == null ? "" : s.length() > 300 ? s.substring(0, 300) : s; }
}
