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
 * 조리 단계 그림(AI): 사진이 없는 단계마다 "그 단계를 하고 있는 모습" 한 장을 만들어 단계의 imageUrl 에 넣는다.
 * 요리 화면은 단계 사진이 없으면 완성 사진을 보여 주는데, 이 그림이 있으면 단계마다 다른 장면이 보인다.
 *
 * - 그림 AI: Google Gemini API 이미지 모델(기본 gemini-3.1-flash-image · generateContent).
 *   참고 그림으로 레시피 표지(완성 모습)와 바로 앞 단계 그림을 함께 보내, 같은 요리 · 같은 그릇으로 이어지게 한다.
 * - 크리에이터가 올린 단계 사진은 절대 바꾸지 않는다. 만든 그림은 URL 끝 "#ai" 로 구분하고 화면에 'AI로 만든 그림' 을 붙인다.
 * - 모든 레시피: 마스터가 '모든 레시피 만들기' 를 누르면 별점 많은 레시피부터 한 장씩 차례로(이번에 만들 최대 수까지) 만든다.
 *   새벽 자동 만들기는 하루 한도(SOTDAM_STEP_IMAGE_DAILY_LIMIT, 기본 0 = 끔) 안에서.
 * - 키(GEMINI_API_KEY)가 없으면 아무것도 하지 않는다.
 */
@Service
public class StepImageService {
    private static final Logger log = LoggerFactory.getLogger(StepImageService.class);
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final long SYSTEM_OWNER = 0L;
    public static final String PURPOSE = "STEP_IMAGE";
    /** 레시피가 연달아 이만큼 실패하면(키 · 한도 · 정책 문제) 전체 작업을 멈춘다 */
    private static final int STOP_AFTER_FAILED_RECIPES = 3;

    private final RecipeRepository recipes;
    private final RecipeIndex index;
    private final StorageService storage;
    private final StorageService.Files_ files;
    private final TransactionTemplate tx;
    private final String apiKey;
    private final String baseUrl;
    private final String model;
    private final int dailyLimit;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).followRedirects(HttpClient.Redirect.NORMAL).build();
    private final ExecutorService worker = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "step-image"); t.setDaemon(true); return t; });
    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicBoolean cancel = new AtomicBoolean(false);
    private final AtomicInteger made = new AtomicInteger();
    private final AtomicInteger failed = new AtomicInteger();
    private final AtomicInteger jobMade = new AtomicInteger();
    private final AtomicInteger jobRecipes = new AtomicInteger();
    private volatile int jobMax;
    private volatile String job;
    private volatile String current;
    private volatile String lastError;

    public StepImageService(RecipeRepository recipes, RecipeIndex index, StorageService storage, StorageService.Files_ files, TransactionTemplate tx,
                            @Value("${sotdam.step-image.api-key:${GEMINI_API_KEY:}}") String apiKey,
                            @Value("${sotdam.step-image.base-url:https://generativelanguage.googleapis.com}") String baseUrl,
                            @Value("${sotdam.step-image.model:${SOTDAM_STEP_IMAGE_MODEL:gemini-3.1-flash-image}}") String model,
                            @Value("${sotdam.step-image.daily-limit:${SOTDAM_STEP_IMAGE_DAILY_LIMIT:0}}") int dailyLimit) {
        this.recipes = recipes; this.index = index; this.storage = storage; this.files = files; this.tx = tx;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = baseUrl.replaceAll("/$", "");
        this.model = model; this.dailyLimit = Math.max(0, dailyLimit);
    }

    public boolean enabled() { return !apiKey.isEmpty(); }

    /** job: 지금 하는 일(recipe · all · nightly, 쉬면 null) · current: 지금 만드는 레시피 · jobMade/jobMax: 이번 작업에서 만든 수/최대 */
    public record Status(boolean enabled, String model, int dailyLimit, long today, boolean running, String job, String current,
                         int jobMade, int jobMax, int jobRecipes, int made, int failed, String lastError) {}

    public Status status() {
        return new Status(enabled(), model, dailyLimit, todayCount(), running.get(), running.get() ? job : null, running.get() ? current : null,
                jobMade.get(), jobMax, jobRecipes.get(), made.get(), failed.get(), lastError);
    }

    long todayCount() {
        var since = LocalDate.now(KST).atStartOfDay(KST).toInstant();
        return files.countByPurposeAndCreatedAtAfter(PURPOSE, since);
    }

    /** 마스터: 레시피 하나의 그림 없는 단계를 모두 만든다(뒤에서) */
    public boolean startRecipe(long recipeId) {
        return start("recipe", 100, () -> makeForRecipe(recipeId, 100));
    }

    /** 마스터: 모든 공개 레시피를 별점 많은 순으로 돌며 그림 없는 단계를 max 장까지 만든다(뒤에서 · 멈출 수 있음) */
    public boolean startAll(int max) {
        int cap = Math.max(1, Math.min(max, 100_000));
        return start("all", cap, () -> runAll(cap));
    }

    /** 이번 작업을 멈춘다(지금 만드는 한 장은 끝까지 만든다) */
    public boolean stop() {
        if (!running.get()) return false;
        cancel.set(true);
        return true;
    }

    /** 새벽 3시 40분(단계 영상 다음): 하루 한도 안에서 모든 레시피를 이어서 만든다 */
    @Scheduled(cron = "0 40 3 * * *", zone = "Asia/Seoul")
    public void nightly() {
        if (!enabled() || dailyLimit <= 0) return;
        int left = dailyLimit - (int) todayCount();
        if (left > 0) start("nightly", left, () -> runAll(left));
    }

    private boolean start(String name, int max, Runnable work) {
        if (!enabled() || !running.compareAndSet(false, true)) return false;
        job = name; jobMax = max; current = null; cancel.set(false);
        jobMade.set(0); jobRecipes.set(0);
        worker.submit(() -> {
            try { work.run(); }
            catch (RuntimeException e) { lastError = e.getMessage(); log.warn("단계 그림 작업 실패: {}", e.toString()); }
            finally { current = null; running.set(false); }
        });
        return true;
    }

    /** 모든 레시피(어른용 제외)를 별점 많은 순으로. 만든 수를 돌려준다 */
    int runAll(int max) {
        List<RecipeIndex.Row> rows = new ArrayList<>(index.published().stream().filter(r -> !r.untranslated()).toList()); // 번역 안 한 원문 레시피에는 만들지 않는다(비용)
        rows.sort(Comparator.comparingInt(RecipeIndex.Row::ratingCount).reversed()
                .thenComparing(Comparator.comparingDouble(RecipeIndex.Row::rating).reversed())
                .thenComparingLong(RecipeIndex.Row::id));
        int left = max, total = 0, failedInRow = 0;
        for (RecipeIndex.Row row : rows) {
            if (left <= 0 || cancel.get()) break;
            if (row.adultOnly()) continue;
            int before = failed.get();
            int n = makeForRecipe(row.id(), left);
            left -= n; total += n;
            if (failed.get() > before && n == 0) {
                if (++failedInRow >= STOP_AFTER_FAILED_RECIPES) { log.warn("단계 그림: 연달아 실패해 멈춰요 — {}", lastError); break; }
            } else if (n > 0) failedInRow = 0;
        }
        return total;
    }

    /** 레시피 하나: 사진 없는 단계를 앞에서부터 max 장까지 만든다. 만든 수를 돌려준다 */
    public int makeForRecipe(long recipeId, int max) {
        Recipe r = recipes.findById(recipeId).orElse(null);
        if (r == null || max <= 0) return 0;
        List<RecipeDtos.Step> steps = List.copyOf(r.getSteps());
        if (steps.stream().noneMatch(s -> blank(s.imageUrl()))) return 0;
        current = r.getTitle();
        jobRecipes.incrementAndGet();
        int n = 0;
        String prevImage = null;
        for (RecipeDtos.Step s : steps) {
            if (n >= max || cancel.get()) break;
            if (!blank(s.imageUrl())) { prevImage = s.imageUrl(); continue; }
            try {
                byte[] img = generate(prompt(r.getTitle(), s, steps.size()), r.getCoverUrl(), prevImage);
                var stored = storage.storeGenerated(SYSTEM_OWNER, PURPOSE, img);
                String url = stored.url() + "#ai";
                if (setImage(recipeId, s.order(), s.text(), url)) { prevImage = url; made.incrementAndGet(); jobMade.incrementAndGet(); n++; }
            } catch (Exception e) {
                failed.incrementAndGet();
                lastError = e.getMessage();
                log.warn("단계 그림 만들기 실패(레시피 {} · {}단계): {}", recipeId, s.order(), e.toString());
                break; // 같은 원인이면 다음 단계도 실패하므로 이 레시피는 멈춘다
            }
        }
        return n;
    }

    /** 그 사이 크리에이터가 단계를 고쳤으면(글이 바뀌었거나 사진을 넣었으면) 넣지 않는다 */
    private boolean setImage(long recipeId, int order, String text, String url) {
        Boolean ok = tx.execute(st -> recipes.findById(recipeId).map(r -> {
            boolean changed = false;
            List<RecipeDtos.Step> next = new ArrayList<>();
            for (RecipeDtos.Step s : r.getSteps()) {
                if (s.order() == order && blank(s.imageUrl()) && java.util.Objects.equals(s.text(), text)) {
                    next.add(new RecipeDtos.Step(s.order(), s.text(), s.needs(), s.timerSeconds(), s.timerLabel(), s.safety(), s.loopVideoUrl(), url));
                    changed = true;
                } else next.add(s);
            }
            if (changed) { r.setSteps(next); recipes.save(r); }
            return changed;
        }).orElse(false));
        return Boolean.TRUE.equals(ok);
    }

    /** 사람 얼굴 · 글자 · 상표 없이, 그 단계의 음식 상태가 보이는 사진 같은 그림 */
    static String prompt(String title, RecipeDtos.Step s, int total) {
        String needs = s.needs() == null || s.needs().isEmpty() ? "" : " Ingredients/tools used in this step: " + String.join(", ", s.needs()) + ".";
        String stage = s.order() >= total
                ? "This is the last step, so the dish may look finished and plated."
                : "Show the food as it looks DURING this step (step " + s.order() + " of " + total + "), not the finished dish.";
        return "Photorealistic food photograph of one cooking step in a home kitchen. Dish: \"" + title + "\". "
                + "Step (may be Korean): \"" + s.text() + "\"." + needs + " " + stage + " "
                + "If reference photos are given, the first shows the finished dish; a second one shows the previous step — keep the same "
                + "cookware, countertop and lighting so the steps feel continuous, but do not copy the photos. "
                + "Only hands may appear; no faces or bodies, no text, captions, labels, logos or brand names. "
                + "45-degree angle, soft natural light, shallow depth of field, landscape 16:9.";
    }

    /** Gemini API 이미지 생성(generateContent · 응답 parts[].inlineData 에 그림이 base64 로 온다) */
    byte[] generate(String prompt, String coverUrl, String prevUrl) throws Exception {
        List<Object> parts = new ArrayList<>();
        for (String u : new String[] {coverUrl, prevUrl}) {
            if (u == null) continue;
            fetchImage(u).ifPresent(i -> parts.add(Map.of("inline_data", Map.of("mime_type", i.type(), "data", Base64.getEncoder().encodeToString(i.bytes())))));
        }
        parts.add(Map.of("text", prompt));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("contents", List.of(Map.of("role", "user", "parts", parts)));
        body.put("generationConfig", Map.of("responseModalities", List.of("IMAGE"), "imageConfig", Map.of("aspectRatio", "16:9")));
        HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl + "/v1beta/models/" + model + ":generateContent"))
                .timeout(Duration.ofMinutes(3))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(Json.write(body))).build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() / 100 != 2) throw new IllegalStateException("그림 AI 응답 " + res.statusCode() + ": " + trim(res.body()));
        JsonNode root = Json.MAPPER.readTree(res.body());
        String data = findImage(root);
        if (data == null) {
            String why = root.path("candidates").path(0).path("finishReason").asString(root.path("promptFeedback").path("blockReason").asString("?"));
            throw new IllegalStateException("그림 AI 응답에 그림이 없어요(" + why + ")");
        }
        byte[] img = Base64.getDecoder().decode(data);
        if (img.length < 1024) throw new IllegalStateException("그림이 너무 작아요");
        return img;
    }

    /** 응답 어디에 있든 mimeType 이 image/* 인 조각의 data 를 찾는다 */
    static String findImage(JsonNode n) {
        if (n == null) return null;
        if (n.isObject()) {
            String mime = n.path("mimeType").asString("");
            if (mime.isEmpty()) mime = n.path("mime_type").asString("");
            if (mime.startsWith("image/") && n.path("data").isString()) return n.path("data").asString();
            for (var e : n.properties()) { String v = findImage(e.getValue()); if (v != null) return v; }
        } else if (n.isArray()) {
            for (JsonNode c : n) { String v = findImage(c); if (v != null) return v; }
        }
        return null;
    }

    record Image(byte[] bytes, String type) {}

    private Optional<Image> fetchImage(String url) {
        try {
            String u = url.replaceFirst("#.*$", "");
            if (!u.startsWith("http://") && !u.startsWith("https://")) return Optional.empty();
            HttpResponse<byte[]> res = http.send(HttpRequest.newBuilder(URI.create(u)).timeout(Duration.ofSeconds(20)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
            if (res.statusCode() / 100 != 2 || res.body().length == 0 || res.body().length > 8 * 1024 * 1024) return Optional.empty();
            String type = StorageService.sniffType(res.body());
            return type != null && type.startsWith("image/") && !type.equals("image/heic") ? Optional.of(new Image(res.body(), type)) : Optional.empty();
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private static boolean blank(String s) { return s == null || s.isBlank(); }

    private static String trim(String s) { return s == null ? "" : s.length() > 300 ? s.substring(0, 300) : s; }
}
