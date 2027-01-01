package com.sotdam.api.extract;

import com.sotdam.api.ai.AiLang;
import com.sotdam.api.ai.AiUsageService;
import com.sotdam.api.ai.ClaudeClient;
import com.sotdam.api.ai.ClaudeClient.Part;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.discovery.DiscoveryDtos;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.kitchen.RecipeImporter;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.upload.StoredFile;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentHashMap;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

/**
 * 사진 · 영상으로 레시피 추출(AI 전용 — 키가 없으면 503).
 *
 * 사진(최대 4장, 촬영 · 앨범): 두 단계
 *  1) 관찰 — 사진 종류(완성 요리 · 손글씨/책 · 포장 · 재료), 요리 이름 후보 3개와 확신도, 보이는 재료와 썬 모양, 조리 흔적, 사진 속 글자 그대로
 *  2) 레시피 — 글 사진이면 적힌 대로 옮기고, 요리 사진이면 관찰을 근거로 거꾸로 설계. 재료마다 근거(TEXT · SEEN · ESTIMATED)
 *  관찰 결과는 1시간 기억해 '요리 이름 고쳐 다시 만들기'는 2단계만 다시 하고 횟수를 세지 않는다.
 *
 * 영상(15분 · 300MB 까지): 후보 장면을 일정 간격으로 뽑아 장면 변화가 큰 곳 위주로 24장(마지막 완성 장면은 늘 포함) +
 *  영상 속 말을 시각과 함께 받아 적어(키가 있을 때) 함께 분석. 재료 · 단계마다 영상 시각과 근거(SPOKEN 포함). 영상은 다 읽으면 바로 지운다.
 *
 * 영상 링크(유튜브 · 쇼츠 · 틱톡 · 릴스): 영상은 내려받지 않고 제목 · 설명란(캡션) · 대표 이미지만. 설명란에 레시피 페이지 링크가 있으면
 *  그 페이지의 구조화된 레시피(재료 · 분량)도 함께 읽는다. 근거에 DESCRIPTION(설명란)이 붙는다.
 *
 * 재료는 솥담 재료 사전과 이어 붙여(matchedSlug) 냉장고털기 · 장보기 · 영양 계산으로 이어지게 한다.
 * 횟수: 사진 · 링크 IMPORT_IMAGE · 영상 IMPORT_VIDEO(월) — 성공했을 때만 센다.
 */
@Service
public class RecipeExtractService {
    private static final Logger log = LoggerFactory.getLogger(RecipeExtractService.class);

    static final int MAX_PHOTOS = 4;
    static final long VIDEO_MAX_BYTES = 300L * 1024 * 1024;
    static final int VIDEO_MAX_SECONDS = 15 * 60;
    static final int FRAMES = 24;
    static final int CANDIDATES = 120;
    static final int FRAME_WIDTH = 1024;
    /** base64 로 10MB 를 넘지 않게(사진 한 장) */
    static final int IMAGE_SEND_MAX = 7_000_000;
    static final Set<String> MODES = Set.of("AUTO", "DISH", "WRITTEN");

    private final ClaudeClient claude;
    private final AiUsageService usage;
    private final StorageService storage;
    private final ExtractJobs jobs;
    private final MediaTools media;
    private final Transcriber transcriber;
    private final RecipeService recipes;
    private final LinkMetadata links;
    private final RecipeImporter importer;
    private final IngredientService dictionary;
    private final TransactionTemplate readTx;
    private final Path tmpRoot;

    /** 관찰 결과 기억(사용자 + 사진 묶음 → 관찰 JSON · 처음 센 시각) */
    private record Observed(JsonNode node, Instant at) {}
    private final Map<String, Observed> observed = new ConcurrentHashMap<>();

    public RecipeExtractService(ClaudeClient claude, AiUsageService usage, StorageService storage, ExtractJobs jobs, MediaTools media,
                                Transcriber transcriber, RecipeService recipes, LinkMetadata links, RecipeImporter importer,
                                IngredientService dictionary, PlatformTransactionManager tx,
                                @Value("${sotdam.extract.tmp-dir:${java.io.tmpdir}}") String tmpDir) {
        this.claude = claude;
        this.usage = usage;
        this.storage = storage;
        this.jobs = jobs;
        this.media = media;
        this.transcriber = transcriber;
        this.recipes = recipes;
        this.links = links;
        this.importer = importer;
        this.dictionary = dictionary;
        this.readTx = new TransactionTemplate(tx);
        this.readTx.setReadOnly(true);
        this.tmpRoot = Path.of(tmpDir).toAbsolutePath().normalize().resolve("sotdam-extract");
    }

    // ═════════════════════════ 사진 ═════════════════════════

    public ExtractDtos.JobView startPhotos(long uid, ExtractDtos.PhotoBody body, String lang) {
        List<String> ids = body == null || body.uploadIds() == null ? List.of() : body.uploadIds().stream().filter(s -> s != null && !s.isBlank()).distinct().toList();
        if (ids.isEmpty()) throw ApiException.invalid("사진을 먼저 골라 주세요");
        if (ids.size() > MAX_PHOTOS) throw ApiException.invalid("사진은 한 번에 " + MAX_PHOTOS + "장까지 읽을 수 있어요");
        String mode = body.mode() == null || !MODES.contains(body.mode()) ? "AUTO" : body.mode();
        String hint = DraftBuilder.cut(body.dishHint(), 60);
        if (!claude.enabled()) return startPhotosRules(uid, ids, mode, hint);
        List<StoredFile> files = new ArrayList<>();
        for (String id : ids) {
            StoredFile f = storage.requireOwned(id, uid, "IMPORT_IMAGE");
            String type = f.getContentType();
            if ("image/heic".equals(type)) throw ApiException.invalid("heic 사진은 읽을 수 없어요. 사진을 다시 고르면 jpg 로 바뀌어 올라가요");
            if (!Set.of("image/jpeg", "image/png", "image/webp").contains(type)) throw ApiException.invalid("사진은 jpg·png·webp만 읽을 수 있어요");
            files.add(f);
        }
        String cacheKey = uid + "|" + mode + "|" + String.join(",", new TreeSet<>(ids));
        sweepObserved();
        boolean cached = observed.containsKey(cacheKey);
        if (!cached) usage.check(uid, AiUsageService.IMPORT_IMAGE);
        return jobs.start(uid, "PHOTO", "사진을 살펴보는 중", job -> runPhotos(job, uid, files, cacheKey, mode, hint, lang), () -> {});
    }

    private void sweepObserved() {
        Instant cut = Instant.now().minus(ExtractJobs.KEEP);
        observed.values().removeIf(o -> o.at().isBefore(cut));
    }

    private ExtractDtos.Result runPhotos(ExtractJobs.Job job, long uid, List<StoredFile> files, String cacheKey, String mode, String hint, String lang) {
        Observed prev = observed.get(cacheKey);
        boolean counted = prev == null;
        List<ClaudeClient.Image> images = new ArrayList<>();
        for (StoredFile f : files) images.add(sendable(f.getContentType(), storage.readBytes(f)));
        JsonNode obs;
        if (prev != null) {
            obs = prev.node();
            job.stage("살펴본 내용으로 다시 만드는 중", 40);
        } else {
            job.stage("사진 종류와 재료를 살펴보는 중", 10);
            obs = claude.visionParts(observeSystem(lang), photoParts(images, "위 사진을 관찰 기록으로 정리해 줘." + modeLine(mode)),
                    OBSERVE_SCHEMA, 6000, "medium", 150).orElseThrow(RecipeExtractService::unreadable);
        }
        String kind = kindOf(obs, mode);
        if ("NOT_FOOD".equals(kind))
            throw ApiException.invalid("음식이나 레시피가 보이지 않아요. 요리 사진이나 레시피가 적힌 사진을 골라 주세요");

        job.stage("written".equals(group(kind)) ? "적힌 레시피를 옮겨 적는 중" : "보이는 재료로 레시피를 짜는 중", 50);
        String user = recipeUser(obs, kind, hint);
        JsonNode recipe = claude.visionParts(recipeSystem(kind, lang), photoParts(images, user), RECIPE_SCHEMA, 12000, "high", 180)
                .orElseThrow(RecipeExtractService::unreadable);
        boolean written = "written".equals(group(kind));
        DraftBuilder.Built b = DraftBuilder.build(recipe, written ? "사진에서 옮긴 레시피" : "사진으로 만든 레시피", 0, written, ExtractDtos.PHOTO_EVIDENCE);
        if (b.draft().ingredients().isEmpty() && b.draft().steps().isEmpty()) throw unreadable();

        job.stage("솥담에 같은 요리가 있는지 찾는 중", 65);
        List<ExtractDtos.Similar> similar = similar(uid, b.draft().title());
        Refined rf = refineIfNovel(job, similar, b, photoParts(images, ""), "PHOTO", written, 0, ExtractDtos.PHOTO_EVIDENCE, hint, lang,
                "관찰 기록:\n" + Json.write(obs));
        b = rf.built();
        List<ExtractDtos.Candidate> candidates = candidates(obs.path("dishCandidates"));
        int top = written || candidates.isEmpty() ? -1 : (hint.isBlank() ? candidates.get(0).confidence() : 90);
        int conf = DraftBuilder.confidence(b, top);

        if (counted) observed.put(cacheKey, new Observed(obs, Instant.now()));
        int remaining = counted ? usage.consume(uid, AiUsageService.IMPORT_IMAGE) : left(uid, AiUsageService.IMPORT_IMAGE);

        List<String> warnings = new ArrayList<>();
        switch (kind) {
            case "DISH" -> warnings.add("완성된 요리 모습으로 거꾸로 짠 레시피예요. 분량과 양념은 실제와 다를 수 있어요");
            case "INGREDIENTS" -> warnings.add("사진 속 재료로 만들 수 있는 요리를 제안했어요");
            default -> { }
        }
        long est = b.count("ESTIMATED");
        if (est > 0 && !written) warnings.add("사진에 보이지 않는 재료는 이 요리에 보통 쓰는 것으로 추정했어요");
        if (est > 0 && written) warnings.add("원문에 없는 재료는 꼭 필요한 것만 보충했어요");
        if (rf.novel()) warnings.add(rf.method() != null ? "솥담에 없는 요리라 재료 손질 · 분량 · 불 세기 · 조리 방식을 한 번 더 꼼꼼히 정리했어요" : "솥담에 없는 요리예요. 정밀 정리는 하지 못해 처음 읽은 내용을 보여 줘요");
        String q = obs.path("quality").asText("GOOD");
        if ("BLURRY".equals(q)) warnings.add("사진이 흐려서 잘못 읽은 곳이 있을 수 있어요");
        if ("DARK".equals(q)) warnings.add("사진이 어두워서 잘못 읽은 곳이 있을 수 있어요");
        if ("PARTIAL".equals(q)) warnings.add("사진에 일부만 보여요. 빠진 내용이 있을 수 있어요");
        warnings.add("AI가 읽은 내용이라 틀릴 수 있어요. 저장 전에 확인해 주세요");
        warnings.add("개인용으로만 저장돼요(공개·판매 불가)");

        return new ExtractDtos.Result(b.draft(), "PHOTO", kind, conf, written ? List.of() : candidates, link(b.ingredients()), b.steps(),
                observations(obs, written), b.tips(), similar, warnings, null, null, !written, counted, remaining, rf.novel(), rf.method(), nutrition(b.draft()));
    }

    static String group(String kind) { return "WRITTEN".equals(kind) || "PACKAGE".equals(kind) ? "written" : "dish"; }

    static String kindOf(JsonNode obs, String mode) {
        String k = obs.path("kind").asText("DISH");
        if (!Set.of("DISH", "WRITTEN", "PACKAGE", "INGREDIENTS", "NOT_FOOD").contains(k)) k = "DISH";
        if ("DISH".equals(mode) && !"NOT_FOOD".equals(k)) return "DISH";
        if ("WRITTEN".equals(mode)) return obs.path("writtenText").asText("").isBlank() && !"WRITTEN".equals(k) ? k : "WRITTEN";
        return k;
    }

    private static String modeLine(String mode) {
        return switch (mode) {
            case "DISH" -> "\n사용자는 이 사진이 '완성된 요리' 사진이라고 했어.";
            case "WRITTEN" -> "\n사용자는 이 사진이 '손글씨·요리책 등 글로 적힌 레시피'라고 했어. 글자를 빠짐없이 옮겨 적어.";
            default -> "";
        };
    }

    private static List<Part> photoParts(List<ClaudeClient.Image> images, String instruction) {
        List<Part> parts = new ArrayList<>();
        for (int i = 0; i < images.size(); i++) {
            if (images.size() > 1) parts.add(Part.text("사진 " + (i + 1) + ":"));
            parts.add(Part.image(images.get(i)));
        }
        parts.add(Part.text(instruction));
        return parts;
    }

    private static String recipeUser(JsonNode obs, String kind, String hint) {
        StringBuilder sb = new StringBuilder();
        sb.append("관찰 기록(1단계 결과):\n").append(Json.write(obs)).append("\n\n");
        if (!hint.isBlank()) sb.append("사용자가 알려 준 요리 이름: ").append(hint).append(" — 이 요리로 만든다.\n");
        sb.append(switch (kind) {
            case "WRITTEN", "PACKAGE" -> "사진에 적힌 레시피를 관찰 기록의 writtenText 와 사진을 대조해 정확히 옮겨 적어 줘.";
            case "INGREDIENTS" -> "사진 속 재료를 주재료로 쓰는 가장 어울리는 가정 요리 하나의 레시피를 만들어 줘.";
            default -> "관찰 기록을 근거로 이 요리를 집에서 똑같이 재현할 수 있는 레시피를 만들어 줘.";
        });
        return sb.toString();
    }

    private static List<String> observations(JsonNode obs, boolean written) {
        List<String> out = new ArrayList<>();
        if (written) {
            long lines = obs.path("writtenText").asText("").lines().filter(l -> !l.isBlank()).count();
            if (lines > 0) out.add("적힌 글 " + lines + "줄을 읽었어요");
            return out;
        }
        for (JsonNode v : obs.path("visibleIngredients")) {
            String name = DraftBuilder.cut(v.path("name").asText(""), 40), form = DraftBuilder.cut(v.path("form").asText(""), 40);
            if (!name.isBlank() && out.size() < 12) out.add(form.isBlank() ? name : name + " · " + form);
        }
        for (JsonNode m : obs.path("cookingMarks")) {
            String x = DraftBuilder.cut(m.asText(""), 80);
            if (!x.isBlank() && out.size() < 16) out.add(x);
        }
        return out;
    }

    static List<ExtractDtos.Candidate> candidates(JsonNode arr) {
        List<ExtractDtos.Candidate> out = new ArrayList<>();
        for (JsonNode c : arr) {
            String name = DraftBuilder.cut(c.path("name").asText(""), 60);
            if (name.isBlank() || out.size() >= 3) continue;
            out.add(new ExtractDtos.Candidate(name, Math.max(0, Math.min(100, c.path("confidence").asInt(0))), DraftBuilder.cut(c.path("reason").asText(""), 160)));
        }
        out.sort((a, b) -> Integer.compare(b.confidence(), a.confidence()));
        return out;
    }

    /** 보낼 수 있는 크기로(jpg · png 가 7MB 를 넘으면 긴 변 2400px jpg 로 다시 저장) */
    static ClaudeClient.Image sendable(String type, byte[] bytes) {
        if (bytes.length <= IMAGE_SEND_MAX) return new ClaudeClient.Image(type, bytes);
        if ("image/webp".equals(type)) throw ApiException.invalid("사진이 너무 커요. 7MB 아래로 줄여 주세요");
        try (InputStream in = new ByteArrayInputStream(bytes)) {
            BufferedImage src = ImageIO.read(in);
            if (src == null) throw ApiException.invalid("사진을 열 수 없어요");
            double s = Math.min(1.0, 2400.0 / Math.max(src.getWidth(), src.getHeight()));
            int w = Math.max(1, (int) (src.getWidth() * s)), h = Math.max(1, (int) (src.getHeight() * s));
            BufferedImage dst = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
            var g = dst.createGraphics();
            g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.drawImage(src, 0, 0, w, h, java.awt.Color.WHITE, null);
            g.dispose();
            return new ClaudeClient.Image("image/jpeg", jpeg(dst, 0.9f));
        } catch (IOException e) {
            throw ApiException.invalid("사진을 열 수 없어요");
        }
    }

    static byte[] jpeg(BufferedImage img, float quality) throws IOException {
        ImageWriter w = ImageIO.getImageWritersByFormatName("jpg").next();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (MemoryCacheImageOutputStream ios = new MemoryCacheImageOutputStream(out)) {
            w.setOutput(ios);
            ImageWriteParam p = w.getDefaultWriteParam();
            p.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            p.setCompressionQuality(quality);
            w.write(null, new IIOImage(img, null, null), p);
        } finally {
            w.dispose();
        }
        return out.toByteArray();
    }

    // ═════════════════════════ 영상 ═════════════════════════

    public ExtractDtos.JobView startVideo(long uid, MultipartFile file, String hint, String lang) {
        if (file == null || file.isEmpty()) throw ApiException.invalid("영상을 먼저 골라 주세요");
        if (file.getSize() > VIDEO_MAX_BYTES) throw ApiException.invalid("영상은 300MB까지 올릴 수 있어요");
        try (InputStream in = file.getInputStream()) {
            if (!isVideo(in.readNBytes(16))) throw ApiException.invalid("영상은 mp4·mov·webm만 읽을 수 있어요");
        } catch (IOException e) {
            throw ApiException.invalid("영상을 읽을 수 없어요");
        }
        boolean noAi = !claude.enabled();
        if (noAi && !speechReady()) {
            // AI · 받아쓰기 모두 없으면: 영상은 읽지 않는다(임시 파일은 요청이 끝나면 사라진다). 적은 요리 이름으로 솥담 레시피를 찾는다
            String dish = dishNameOrThrow(hint, "영상");
            return jobs.start(uid, "VIDEO", "솥담에서 같은 요리를 찾는 중", job -> fromSotdam(job, uid, dish, "VIDEO", "VIDEO", null, null, false,
                    List.of("영상은 읽지 않고 바로 지웠어요(" + NO_AI + "). 적은 요리 이름으로 솥담 레시피를 찾아 초안을 만들었어요")), () -> {});
        }
        if (!media.available())
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_UNAVAILABLE", "지금은 영상으로 가져오기를 쓸 수 없어요. 완성된 요리나 레시피 사진으로 해 주세요");
        usage.check(uid, AiUsageService.IMPORT_VIDEO);
        Path dir;
        Path video;
        try {
            Files.createDirectories(tmpRoot);
            dir = Files.createTempDirectory(tmpRoot, "v");
            video = dir.resolve("input.bin");
            file.transferTo(video);
        } catch (IOException e) {
            throw new IllegalStateException("영상 임시 저장 실패", e);
        }
        String h = DraftBuilder.cut(hint, 60);
        if (noAi) return jobs.start(uid, "VIDEO", "영상을 받았어요", job -> runVideoSpeech(job, uid, dir, video, h), () -> MediaTools.deleteTree(dir));
        return jobs.start(uid, "VIDEO", "영상을 받았어요", job -> runVideo(job, uid, dir, video, h, lang), () -> MediaTools.deleteTree(dir));
    }

    /** mp4 · mov · m4v · 3gp(ftyp) 또는 webm · mkv(EBML) */
    static boolean isVideo(byte[] h) {
        if (h.length >= 8 && h[4] == 'f' && h[5] == 't' && h[6] == 'y' && h[7] == 'p') {
            String brand = h.length >= 12 ? new String(h, 8, 4, java.nio.charset.StandardCharsets.US_ASCII) : "";
            return !Set.of("heic", "heix", "hevc", "mif1", "msf1", "avif").contains(brand);
        }
        return h.length >= 4 && (h[0] & 0xff) == 0x1A && (h[1] & 0xff) == 0x45 && (h[2] & 0xff) == 0xDF && (h[3] & 0xff) == 0xA3;
    }

    private ExtractDtos.Result runVideo(ExtractJobs.Job job, long uid, Path dir, Path video, String hint, String lang) throws Exception {
        job.stage("영상 길이와 소리를 확인하는 중", 5);
        MediaTools.Probe p = media.probe(video);
        if (!p.hasVideo()) throw ApiException.invalid("화면이 없는 파일이에요. 요리 영상을 올려 주세요");
        if (p.durationSeconds() > VIDEO_MAX_SECONDS + 5) throw ApiException.invalid("영상은 15분까지 읽을 수 있어요. 요리 부분만 잘라 올려 주세요");
        if (p.durationSeconds() < 2) throw ApiException.invalid("영상이 너무 짧아요");
        int seconds = (int) Math.ceil(p.durationSeconds());

        job.stage("장면이 바뀌는 곳을 고르는 중", 12);
        Path frames = Files.createDirectory(dir.resolve("frames"));
        double fps = FrameSelector.candidateFps(p.durationSeconds(), CANDIDATES);
        List<Path> cands = media.candidates(video, frames, fps, FRAME_WIDTH);
        Path last = media.lastFrame(video, frames, FRAME_WIDTH);
        List<FrameSelector.Thumb> thumbs = new ArrayList<>();
        List<Path> files = new ArrayList<>();
        for (int i = 0; i < cands.size(); i++) {
            thumbs.add(MediaTools.thumb(Math.min(p.durationSeconds(), i / fps), cands.get(i)));
            files.add(cands.get(i));
        }
        if (last != null) {
            thumbs.add(MediaTools.thumb(Math.max(0, p.durationSeconds() - 1), last));
            files.add(last);
        }
        if (thumbs.isEmpty()) throw ApiException.invalid("영상에서 장면을 뽑지 못했어요. 다른 영상으로 해 주세요");
        List<Integer> pick = FrameSelector.select(thumbs, FRAMES);

        Optional<Transcriber.Transcript> transcript = Optional.empty();
        if (p.hasAudio() && transcriber.enabled()) {
            job.stage("영상 속 말을 받아 적는 중", 30);
            Path audio = media.audio(video, dir);
            transcript = transcriber.transcribe(audio).filter(t -> !t.isEmpty());
        }
        // 다 쓴 원본 영상은 바로 지운다(장면 그림만 남김)
        Files.deleteIfExists(video);

        job.stage("장면과 말을 맞춰 레시피로 정리하는 중", 50);
        List<Part> parts = new ArrayList<>();
        for (int n = 0; n < pick.size(); n++) {
            int idx = pick.get(n);
            boolean isLast = n == pick.size() - 1;
            parts.add(Part.text("장면 " + (n + 1) + " · " + FrameSelector.clock(thumbs.get(idx).second()) + (isLast ? " (마지막 장면)" : "") + ":"));
            parts.add(Part.image(new ClaudeClient.Image("image/jpeg", Files.readAllBytes(files.get(idx)))));
        }
        StringBuilder user = new StringBuilder();
        user.append("영상 길이: ").append(FrameSelector.clock(p.durationSeconds())).append(" (").append(seconds).append("초)\n");
        if (transcript.isPresent()) user.append("\n영상 속 말(받아 적은 글, [분:초] 시각):\n").append(Transcriber.asText(transcript.get(), 40_000));
        else user.append(p.hasAudio() ? "\n영상 속 말은 받아 적지 못했어. 장면만으로 판단해.\n" : "\n이 영상에는 소리가 없어. 장면과 화면 글자만으로 판단해.\n");
        if (!hint.isBlank()) user.append("\n사용자가 알려 준 요리 이름: ").append(hint).append("\n");
        String evidenceText = user.toString();
        List<Part> evidence = new ArrayList<>(parts);
        evidence.add(Part.text(evidenceText));
        user.append("\n위 장면과 말을 근거로 이 영상의 레시피를 정리해 줘.");
        parts.add(Part.text(user.toString()));
        JsonNode n = claude.visionParts(videoSystem(lang), parts, VIDEO_SCHEMA, 16000, "high", 300).orElseThrow(RecipeExtractService::unreadable);
        if (!n.path("isCooking").asBoolean(true))
            throw ApiException.invalid("요리 과정이 보이지 않는 영상이에요. 요리하는 영상을 올려 주세요");
        DraftBuilder.Built b = DraftBuilder.build(n, "영상으로 만든 레시피", seconds, false, ExtractDtos.VIDEO_EVIDENCE);
        if (b.draft().ingredients().isEmpty() && b.draft().steps().isEmpty()) throw unreadable();

        job.stage("솥담에 같은 요리가 있는지 찾는 중", 70);
        List<ExtractDtos.Similar> similar = similar(uid, b.draft().title());
        Refined rf = refineIfNovel(job, similar, b, evidence, "VIDEO", false, seconds, ExtractDtos.VIDEO_EVIDENCE, hint, lang, "");
        b = rf.built();
        List<ExtractDtos.Candidate> candidates = candidates(n.path("dishCandidates"));
        int conf = DraftBuilder.confidence(b, -1);
        if (transcript.isEmpty()) conf = Math.min(conf, 70);
        int remaining = usage.consume(uid, AiUsageService.IMPORT_VIDEO);

        List<String> warnings = new ArrayList<>();
        if (transcript.isEmpty()) warnings.add(p.hasAudio() ? "영상 속 말을 받아 적지 못해 장면만으로 읽었어요. 분량은 화면으로 추정한 값이에요" : "소리가 없는 영상이라 분량은 화면으로 추정한 값이에요");
        if (rf.novel()) warnings.add(rf.method() != null ? "솥담에 없는 요리라 재료 손질 · 분량 · 불 세기 · 조리 방식을 한 번 더 꼼꼼히 정리했어요" : "솥담에 없는 요리예요. 정밀 정리는 하지 못해 처음 읽은 내용을 보여 줘요");
        if (b.count("SPOKEN") + b.count("TEXT") > 0) warnings.add("'말로 들음'·'자막·글' 표시가 붙은 분량은 영상에 나온 그대로예요");
        warnings.add("AI가 읽은 내용이라 틀릴 수 있어요. 저장 전에 확인해 주세요");
        warnings.add("올린 영상은 읽은 뒤 바로 지웠어요");
        warnings.add("개인용으로만 저장돼요(공개·판매 불가)");
        return new ExtractDtos.Result(b.draft(), "VIDEO", "VIDEO", conf, candidates, link(b.ingredients()), b.steps(), List.of(), b.tips(), similar,
                warnings, new ExtractDtos.VideoInfo(seconds, pick.size(), transcript.isPresent()), null, false, true, remaining, rf.novel(), rf.method(), nutrition(b.draft()));
    }

    // ═════════════════════════ 영상 링크 ═════════════════════════

    public ExtractDtos.JobView startLink(long uid, ExtractDtos.LinkBody body, String lang) {
        VideoLink.Parsed p = body == null ? null : VideoLink.parse(body.url());
        if (p == null) throw ApiException.invalid("영상 공유 링크가 아니에요. 레시피 웹페이지는 링크 가져오기로 읽어 주세요");
        String hint = DraftBuilder.cut(body.dishHint(), 60);
        if (!claude.enabled()) return jobs.start(uid, "LINK", "영상 정보를 읽는 중", job -> runLinkRules(job, uid, p, hint), () -> {});
        usage.check(uid, AiUsageService.IMPORT_IMAGE);
        return jobs.start(uid, "LINK", "영상 정보를 읽는 중", job -> runLink(job, uid, p, hint, lang), () -> {});
    }

    private ExtractDtos.Result runLink(ExtractJobs.Job job, long uid, VideoLink.Parsed p, String hint, String lang) {
        job.stage("영상 제목과 설명란을 읽는 중", 10);
        LinkMetadata.Meta meta = links.fetch(p);
        if (meta.title().isBlank() && !meta.hasDescription()) {
            throw ApiException.invalid("INSTAGRAM".equals(p.platform())
                    ? "이 영상의 설명을 가져올 수 없어요. 영상 파일을 저장해 '영상' 탭으로 올려 주세요"
                    : "영상 정보를 읽지 못했어요. 공개 영상인지 확인하거나 영상 파일을 직접 올려 주세요");
        }
        String linkedUrl = null;
        RecipeImporter.Draft linked = null;
        List<String> candidatesUrls = VideoLink.recipeLinks(meta.description(), 3);
        if (!candidatesUrls.isEmpty()) {
            job.stage("설명란의 레시피 링크를 읽는 중", 25);
            for (String u : candidatesUrls) {
                try {
                    RecipeImporter.Draft d = importer.fromUrl(u).draft();
                    if (d != null && !d.ingredients().isEmpty()) { linked = d; linkedUrl = u; break; }
                } catch (Exception ignored) { /* 레시피가 없는 페이지 — 다음 링크 */ }
            }
        }
        Optional<ClaudeClient.Image> thumb = links.thumbnail(meta.thumbnailUrl());
        // 유튜브는 영상 약 25% · 50% · 75% 지점 장면을 자동으로 만들어 둔다(공개 이미지) — 대표 장면 한 장보다 재료 · 과정이 더 보인다
        List<ClaudeClient.Image> middle = "YOUTUBE".equals(p.platform()) ? links.youtubeMiddleFrames(p.id()) : List.of();

        job.stage("설명란과 대표 장면으로 레시피를 정리하는 중", 45);
        List<Part> parts = new ArrayList<>();
        thumb.ifPresent(img -> { parts.add(Part.text("대표 장면(썸네일):")); parts.add(Part.image(img)); });
        for (int i = 0; i < middle.size(); i++) {
            parts.add(Part.text("영상 중간 장면 " + (i + 1) + "(영상의 약 " + (25 * (i + 1)) + "% 지점):"));
            parts.add(Part.image(middle.get(i)));
        }
        StringBuilder user = new StringBuilder();
        user.append("영상 제목: ").append(DraftBuilder.cut(meta.title(), 300)).append("\n");
        if (meta.durationSeconds() > 0) user.append("영상 길이: ").append(FrameSelector.clock(meta.durationSeconds())).append("\n");
        user.append(meta.hasDescription() ? "\n설명란(캡션) 원문:\n" + DraftBuilder.cut(meta.description(), 8000) + "\n" : "\n설명란은 읽지 못했어.\n");
        if (linked != null) user.append("\n설명란에 연결된 레시피 페이지에서 읽은 내용(근거 TEXT):\n").append(Json.write(linkedSummary(linked))).append("\n");
        if (!hint.isBlank()) user.append("\n사용자가 알려 준 요리 이름: ").append(hint).append("\n");
        List<Part> evidence = new ArrayList<>(parts);
        evidence.add(Part.text(user.toString()));
        user.append("\n위 정보만 근거로 이 영상의 레시피를 정리해 줘.");
        parts.add(Part.text(user.toString()));
        JsonNode n = claude.visionParts(linkSystem(lang), parts, LINK_SCHEMA, 12000, "high", 180).orElseThrow(RecipeExtractService::unreadable);
        if (!n.path("isRecipe").asBoolean(true))
            throw ApiException.invalid("이 영상에서는 레시피를 찾지 못했어요. 요리 영상이라면 영상 파일을 직접 올려 주세요");
        DraftBuilder.Built b = DraftBuilder.build(n, "영상 링크로 만든 레시피", 0, false, ExtractDtos.LINK_EVIDENCE);
        if (b.draft().ingredients().isEmpty() && b.draft().steps().isEmpty()) throw unreadable();
        job.stage("솥담에 같은 요리가 있는지 찾는 중", 65);
        List<ExtractDtos.Similar> similar = similar(uid, b.draft().title());
        Refined rf = refineIfNovel(job, similar, b, evidence, "LINK", false, 0, ExtractDtos.LINK_EVIDENCE, hint, lang, "");
        b = rf.built();
        RecipeImporter.Draft d = b.draft();
        RecipeImporter.Draft draft = new RecipeImporter.Draft(d.title(), d.summary(), d.servings(), d.minutes(), d.category(), d.country(), d.course(),
                d.ingredients(), d.steps(), null, p.canonicalUrl());

        List<ExtractDtos.Candidate> candidates = candidates(n.path("dishCandidates"));
        int conf = DraftBuilder.confidence(b, -1);
        if (linked == null && !meta.hasDescription()) conf = Math.min(conf, 40);
        int remaining = usage.consume(uid, AiUsageService.IMPORT_IMAGE);

        List<String> warnings = new ArrayList<>();
        long total = b.ingredients().size(), est = b.count("ESTIMATED");
        if (rf.novel()) warnings.add(rf.method() != null ? "솥담에 없는 요리라 재료 손질 · 분량 · 불 세기 · 조리 방식을 한 번 더 꼼꼼히 정리했어요" : "솥담에 없는 요리예요. 정밀 정리는 하지 못해 처음 읽은 내용을 보여 줘요");
        if (linked != null) warnings.add("설명란에 연결된 레시피 페이지의 재료와 분량을 함께 읽었어요");
        if (!meta.hasDescription()) warnings.add("설명란을 읽지 못해 제목과 대표 장면만으로 추정했어요");
        if (total > 0 && est * 2 > total)
            warnings.add("영상 정보에 없는 재료가 많아 추정했어요. 영상 파일을 직접 올리면 장면과 말을 함께 읽어 더 정확해요");
        warnings.add("영상은 내려받지 않고 공개된 제목 · 설명란 · 대표 이미지만 읽었어요. 원본 링크를 함께 저장해요");
        warnings.add("AI가 읽은 내용이라 틀릴 수 있어요. 저장 전에 확인해 주세요");
        warnings.add("개인용으로만 저장돼요(공개·판매 불가)");
        return new ExtractDtos.Result(draft, "LINK", "LINK", conf, candidates, link(b.ingredients()), b.steps(), List.of(), b.tips(), similar, warnings,
                null, new ExtractDtos.LinkInfo(p.platform(), p.canonicalUrl(), meta.hasDescription(), linkedUrl, thumb.isPresent()), false, true, remaining,
                rf.novel(), rf.method(), nutrition(draft));
    }

    private static Map<String, Object> linkedSummary(RecipeImporter.Draft d) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", d.title());
        m.put("servings", d.servings());
        m.put("ingredients", d.ingredients().stream().map(i -> i.name() + " " + (i.household() == null ? "" : i.household())).toList());
        m.put("steps", d.steps().stream().map(RecipeImporter.DraftStep::text).limit(40).toList());
        return m;
    }

    // ═════════════════════════ 솥담에 없는 요리: 정밀 정리 ═════════════════════════

    record Refined(DraftBuilder.Built built, ExtractDtos.Method method, boolean novel) {}

    /**
     * 솥담에 같은 요리가 없으면 비교할 기준 레시피가 없어 틀린 곳을 잡기 어렵다. 그래서 1차 초안을 근거 자료(사진 · 장면 · 받아 적은 말 · 설명란)와
     * 한 줄씩 다시 대조하는 2차 정리를 한다: 빠진 재료 · 모든 재료의 그램 · 손질과 썰기 · 단계별 불 세기와 다 됐는지 보는 기준 · 조리 방식 분석.
     *  - 근거는 올라가지 않는다(1차 근거 유지, 새 재료는 추정) · 글로 적힌 레시피는 원문을 바꾸지 않고 불 세기 · 기준 · 조리 방식만 더한다
     *  - 실패해도 1차 결과를 그대로 준다(횟수도 한 번만 센다)
     */
    Refined refineIfNovel(ExtractJobs.Job job, List<ExtractDtos.Similar> similar, DraftBuilder.Built b, List<Part> evidence, String source,
                          boolean written, int videoSeconds, java.util.Set<String> allowed, String hint, String lang, String extra) {
        if (!similar.isEmpty()) return new Refined(b, null, false);
        job.stage("솥담에 없는 요리라 재료와 조리법을 더 꼼꼼히 정리하는 중", 75);
        List<Part> parts = new ArrayList<>();
        for (Part p : evidence) if (p.image() != null || (p.text() != null && !p.text().isBlank())) parts.add(p);
        StringBuilder u = new StringBuilder();
        if (!extra.isBlank()) u.append(extra).append("\n\n");
        u.append("1차 초안(근거 포함):\n").append(Json.write(draftForReview(b))).append("\n");
        if (!hint.isBlank()) u.append("\n사용자가 알려 준 요리 이름: ").append(hint).append("\n");
        u.append(written ? "\n원문은 그대로 두고 단계별 불 세기 · 기준과 조리 방식만 분석해 줘." : "\n근거 자료와 대조해 이 초안을 정밀하게 다듬어 줘.");
        parts.add(Part.text(u.toString()));
        Optional<JsonNode> r = claude.visionParts(refineSystem(source, written, lang), parts, REFINE_SCHEMA, 16000, "high", 300);
        if (r.isEmpty()) return new Refined(b, null, true);
        ExtractDtos.Method method = DraftBuilder.method(r.get());
        DraftBuilder.Built x = DraftBuilder.build(r.get(), b.draft().title(), videoSeconds, false, allowed);
        if (written) {
            List<ExtractDtos.StepMeta> steps = b.steps();
            if (x.steps().size() == steps.size()) {
                List<ExtractDtos.StepMeta> zipped = new ArrayList<>();
                for (int i = 0; i < steps.size(); i++) zipped.add(steps.get(i).withDetail(x.steps().get(i).heat(), x.steps().get(i).cue()));
                steps = zipped;
            }
            return new Refined(new DraftBuilder.Built(b.draft(), b.ingredients(), steps, b.tips(), b.modelConfidence()), method, true);
        }
        if (x.draft().ingredients().isEmpty() || x.draft().steps().isEmpty()) return new Refined(b, method, true);
        return new Refined(DraftBuilder.keepEvidence(x, b), method, true);
    }

    private static Map<String, Object> draftForReview(DraftBuilder.Built b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", b.draft().title());
        m.put("servings", b.draft().servings());
        m.put("minutes", b.draft().minutes());
        List<Map<String, Object>> ings = new ArrayList<>();
        for (int i = 0; i < b.draft().ingredients().size(); i++) {
            var ing = b.draft().ingredients().get(i);
            var meta = b.ingredients().get(i);
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("name", ing.name()); x.put("amount", ing.household()); x.put("grams", ing.grams()); x.put("evidence", meta.evidence());
            if (meta.atSecond() != null) x.put("atSecond", meta.atSecond());
            if (ing.note() != null) x.put("note", ing.note());
            ings.add(x);
        }
        m.put("ingredients", ings);
        List<Map<String, Object>> steps = new ArrayList<>();
        for (int i = 0; i < b.draft().steps().size(); i++) {
            var st = b.draft().steps().get(i);
            var meta = b.steps().get(i);
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("text", st.text()); x.put("timerSeconds", st.timerSeconds()); x.put("evidence", meta.evidence());
            if (meta.startSecond() != null) x.put("startSecond", meta.startSecond());
            steps.add(x);
        }
        m.put("steps", steps);
        return m;
    }

    static String refineSystem(String source, boolean written, String lang) {
        String evidence = switch (source) {
            case "VIDEO" -> "영상 장면(시각 표시)과 받아 적은 말";
            case "LINK" -> "영상 제목 · 설명란 · 대표 장면 · 연결된 레시피 페이지";
            default -> "사진과 관찰 기록";
        };
        if (written) return """
                너는 숙련된 조리 연구가야. 글로 적힌 레시피(손글씨 · 책 · 포장)를 분석한다. 솥담에 같은 요리가 없어 원문을 더 깊이 읽어 따라 하기 쉽게 만든다.
                - 원문은 바꾸지 않는다: ingredients 와 steps 는 초안과 같은 개수 · 같은 순서 · 같은 글로 그대로 둔다(evidence 도 그대로).
                - 각 단계에 heat(불 세기: NONE · LOW · MEDIUM_LOW · MEDIUM · MEDIUM_HIGH · HIGH)와 cue(다 됐는지 보는 기준: 색 · 소리 · 질감 · 냄새 · 온도)를
                  원문과 이 조리법의 상식으로 알 수 있는 만큼 단다. 불을 쓰지 않는 단계는 NONE, cue 는 없으면 빈 문자열.
                - method: style(조리 방식 한 줄), techniques(핵심 기법), heatProfile(불 조절 흐름), keyPoints(맛을 좌우하는 요점 최대 5개), equipment(도구).
                - tips: 원문만으로는 헷갈릴 부분을 짚는 요령 최대 4개. confidence 는 정직하게.
                """ + AiLang.instruction(lang);
        return """
                너는 숙련된 조리 연구가야. 이 요리는 솥담 레시피 데이터베이스에 없어 비교할 기준 레시피가 없다.
                1차 초안을 근거 자료(%s)와 한 줄씩 대조해 검토하고, 집에서 그대로 따라 하면 같은 맛 · 같은 모양이 나오도록 정밀하게 다듬는다.
                검토 순서:
                1) 빠진 재료: 근거 자료에 보이거나 들리거나 적혀 있는데 초안에 없는 재료(고명 · 기름 · 물 · 육수 · 밑간 · 마무리 양념 포함)를 더한다.
                   근거에 없지만 이 요리에 꼭 필요한 것만 evidence=ESTIMATED 로 더한다. 근거와 맞지 않는 재료는 뺀다.
                2) 분량: 모든 재료에 구체적인 숫자 분량(amount)과 grams(그램 추정치)를 채운다. 액체는 note 에 ml 도. 인분 · 그릇 크기와 맞는지,
                   양념 비율(예: 간장:설탕:물)이 이 요리 종류에 맞는지 점검한다. 근거에 적히거나 말로 나온 분량은 절대 바꾸지 않는다.
                3) prep: 재료마다 손질 · 썰기 모양과 크기(예: '0.5cm 두께 반달썰기', '4cm 길이로 썰기', '찬물에 30분 불리기', '키친타월로 핏물 빼기')를 근거에 맞게 쓴다.
                4) steps: 한 단계에 한 동작으로 쪼갠다. heat(불 세기: NONE · LOW · MEDIUM_LOW · MEDIUM · MEDIUM_HIGH · HIGH), timerSeconds(기다리는 초, 없으면 0),
                   cue(다 됐는지 보는 기준: 색 · 소리 · 질감 · 냄새 · 온도, 예: '가장자리가 노릇하고 기름이 지글거리는 소리')를 단다.
                   재료를 넣는 순서와 시점이 근거와 맞는지 확인한다. 영상이면 startSecond(그 단계가 시작되는 영상 속 초, 모르면 -1)를 지키거나 바로잡고,
                   재료의 atSecond(처음 넣는 초, 모르면 -1)도 채운다. 사진 · 링크면 둘 다 -1.
                5) method: style(조리 방식 한 줄 요약, 예: '센 불에 볶아 향을 낸 뒤 자작하게 졸임'), techniques(핵심 기법, 예: '고기 겉면 갈색으로 굽기', '전분물로 농도 맞추기'),
                   heatProfile(불 조절 흐름, 예: '센 불 3분 → 중약불 15분 → 불 끄고 뜸 5분'), keyPoints(맛을 좌우하는 요점 최대 5개), equipment(필요한 도구).
                6) evidence: 1차 초안의 근거를 그대로 쓴다. 새로 더한 재료는 근거 자료에 실제로 있을 때만 그 근거, 아니면 ESTIMATED. 근거를 부풀리지 않는다.
                7) 덜 익히면 위험한 재료(닭 · 돼지 · 다진 고기 · 달걀 · 조개)는 충분히 익었는지 보는 기준(속 색 · 중심 온도)을 cue 에 넣는다.
                8) title 은 일반적인 요리 이름(가게 · 상표 · 사람 이름 없이), summary 한 줄, servings · minutes 정수, category, tips 최대 4개, confidence 는 정직하게.
                """.formatted(evidence) + AiLang.instruction(lang);
    }

    // ═════════════════════════ AI 없이(규칙) ═════════════════════════
    // AI 키가 없을 때의 길. 사진 · 영상 내용은 읽지 못하므로, 사용자가 적은 요리 이름으로 솥담의 같은 요리 레시피를 찾아 초안으로 준다.
    // 영상 링크는 설명란에 연결된 레시피 페이지 → 설명란 글(규칙으로 재료 · 순서 나누기) → 솥담의 같은 요리 순서로 찾는다.
    // AI 를 쓰지 않으니 사용 횟수는 세지 않는다. 지어낸 내용은 넣지 않고, 솥담 레시피에서 온 재료는 모두 '추정'으로 표시한다.

    static final String NO_AI = "AI 없이 동작 중";

    static String dishNameOrThrow(String hint, String what) {
        String h = DraftBuilder.cut(hint, 60);
        if (h.length() < 2)
            throw ApiException.invalid("지금은 AI 없이 동작해요. " + what + " 내용은 읽지 못하니 요리 이름을 적어 주세요. 솥담의 같은 요리 레시피로 초안을 만들어요");
        return h;
    }

    private ExtractDtos.JobView startPhotosRules(long uid, List<String> ids, String mode, String hint) {
        if ("WRITTEN".equals(mode))
            throw ApiException.invalid("지금은 AI 없이 동작해서 손글씨 · 책 사진의 글을 읽지 못해요. 글을 옮겨 적어 '글' 탭에 붙여 넣어 주세요");
        String dish = dishNameOrThrow(hint, "사진");
        for (String id : ids) storage.requireOwned(id, uid, "IMPORT_IMAGE");
        return jobs.start(uid, "PHOTO", "솥담에서 같은 요리를 찾는 중", job -> fromSotdam(job, uid, dish, "PHOTO", "DISH", null, null, true,
                List.of("사진 내용은 읽지 않았어요(" + NO_AI + "). 적은 요리 이름으로 솥담 레시피를 찾아 초안을 만들었어요")), () -> {});
    }

    /** 솥담의 같은 요리 레시피(잠기지 않은 것)로 초안. 없으면 안내와 함께 실패 */
    ExtractDtos.Result fromSotdam(ExtractJobs.Job job, long uid, String dish, String source, String kind, String sourceUrl,
                                  ExtractDtos.LinkInfo linkInfo, boolean canRetry, List<String> notes) {
        job.stage("솥담에서 같은 요리를 찾는 중", 30);
        List<ExtractDtos.Similar> similar = similar(uid, dish);
        RecipeDtos.RecipeDetail base = null;
        for (ExtractDtos.Similar s : similar) {
            try {
                RecipeDtos.RecipeDetail r = readTx.execute(tx -> recipes.detail(s.slug(), uid));
                if (r != null && !r.locked() && r.ingredients() != null && !r.ingredients().isEmpty() && r.steps() != null && !r.steps().isEmpty()) { base = r; break; }
            } catch (RuntimeException ignored) { /* 성인 전용 · 비공개 — 다음 후보 */ }
        }
        if (base == null)
            throw ApiException.invalid("솥담에서 '" + dish + "' 레시피를 찾지 못했어요. 다른 이름으로 적거나, 레시피 글을 '글' 탭에 붙여 넣어 주세요");
        job.stage("초안을 만드는 중", 70);
        List<RecipeImporter.DraftIngredient> ings = base.ingredients().stream()
                .map(i -> new RecipeImporter.DraftIngredient(i.name(), i.household(), i.grams(), i.note())).toList();
        List<RecipeImporter.DraftStep> steps = base.steps().stream()
                .map(s -> new RecipeImporter.DraftStep(s.order(), s.text(), s.timerSeconds())).toList();
        RecipeImporter.Draft draft = new RecipeImporter.Draft(base.title(), base.summary(), base.servings() > 0 ? base.servings() : null,
                base.minutes() > 0 ? base.minutes() : null, base.category(), base.country(), base.course(), ings, steps, null, sourceUrl);
        List<ExtractDtos.IngredientMeta> im = ings.stream().map(i -> new ExtractDtos.IngredientMeta(i.name(), "ESTIMATED", null, null, null)).toList();
        List<ExtractDtos.StepMeta> sm = steps.stream().map(s -> new ExtractDtos.StepMeta(s.order(), "ESTIMATED", null)).toList();
        List<String> warnings = new ArrayList<>(notes);
        warnings.add("솥담의 '" + base.title() + "' 레시피를 바탕으로 했어요. 실제 요리와 재료 · 분량이 다를 수 있으니 확인해 주세요");
        warnings.add("개인용으로만 저장돼요(공개·판매 불가)");
        int remaining = left(uid, "VIDEO".equals(source) ? AiUsageService.IMPORT_VIDEO : AiUsageService.IMPORT_IMAGE);
        return new ExtractDtos.Result(draft, source, kind, 40, List.of(new ExtractDtos.Candidate(dish, 100, "직접 적은 요리 이름")), link(im), sm,
                List.of(), List.of(), similar, warnings, null, linkInfo, canRetry, false, remaining, false, null, nutrition(draft));
    }

    /** AI 없이 영상 받아쓰기를 쓸 수 있는가(ffmpeg + 받아쓰기 키) */
    public boolean speechReady() { return media.available() && transcriber.enabled(); }

    private static final java.util.regex.Pattern DISH_SAID = java.util.regex.Pattern.compile(
            "(?:오늘은|오늘|이번에는|이번엔)?\\s*([가-힣][가-힣 ]{1,14}?)(?:을|를)\\s*(?:만들|해 볼|해볼|요리해|준비했)");

    /** 영상(AI 없이): 소리 → 받아쓰기 → 규칙으로 재료 · 분량 · 순서. 못 알아들으면 적은 요리 이름으로 솥담 레시피 */
    private ExtractDtos.Result runVideoSpeech(ExtractJobs.Job job, long uid, Path dir, Path video, String hint) throws Exception {
        job.stage("영상 길이와 소리를 확인하는 중", 5);
        MediaTools.Probe p = media.probe(video);
        if (!p.hasVideo()) throw ApiException.invalid("화면이 없는 파일이에요. 요리 영상을 올려 주세요");
        if (p.durationSeconds() > VIDEO_MAX_SECONDS + 5) throw ApiException.invalid("영상은 15분까지 읽을 수 있어요. 요리 부분만 잘라 올려 주세요");
        if (p.durationSeconds() < 2) throw ApiException.invalid("영상이 너무 짧아요");
        int seconds = (int) Math.ceil(p.durationSeconds());
        if (!p.hasAudio()) return speechFallback(job, uid, hint, "소리가 없는 영상이라 받아 적을 말이 없었어요");

        job.stage("영상 속 말을 받아 적는 중", 20);
        Path audio = media.audio(video, dir);
        Optional<Transcriber.Transcript> tr = transcriber.transcribe(audio).filter(t -> !t.isEmpty());
        int remaining = usage.consume(uid, AiUsageService.IMPORT_VIDEO); // 받아쓰기는 유료라 셈
        if (tr.isEmpty()) return speechFallback(job, uid, hint, "영상 속 말을 받아 적지 못했어요");

        return speechResult(job, uid, tr.get().segments(), seconds, hint, remaining, true);
    }

    /** 브라우저가 받아 적은 말(기기 안 Whisper)로 레시피 — 서버는 영상을 받지 않고, 돈이 들지 않으니 횟수를 세지 않는다 */
    public ExtractDtos.JobView startTranscript(long uid, ExtractDtos.TranscriptBody body) {
        List<ExtractDtos.TranscriptSegment> in = body == null || body.segments() == null ? List.of() : body.segments();
        if (in.isEmpty()) throw ApiException.invalid("받아 적은 말이 없어요. 말소리가 있는 영상인지 확인해 주세요");
        if (in.size() > 3000) throw ApiException.invalid("받아 적은 말이 너무 길어요. 15분까지의 영상만 읽을 수 있어요");
        double dur = body.durationSeconds() == null ? 0 : body.durationSeconds();
        if (dur > VIDEO_MAX_SECONDS + 5) throw ApiException.invalid("영상은 15분까지 읽을 수 있어요. 요리 부분만 잘라 올려 주세요");
        List<Transcriber.Segment> segs = new ArrayList<>();
        int chars = 0;
        for (ExtractDtos.TranscriptSegment s : in) {
            if (s == null || s.text() == null || s.text().isBlank()) continue;
            String text = DraftBuilder.cut(s.text(), 500);
            chars += text.length();
            if (chars > 60_000) break;
            double start = s.start() == null || s.start() < 0 ? 0 : Math.min(s.start(), VIDEO_MAX_SECONDS + 5);
            double end = s.end() == null || s.end() < start ? start : Math.min(s.end(), VIDEO_MAX_SECONDS + 5);
            segs.add(new Transcriber.Segment(start, end, text));
        }
        if (segs.isEmpty()) throw ApiException.invalid("받아 적은 말이 없어요. 말소리가 있는 영상인지 확인해 주세요");
        int seconds = (int) Math.ceil(Math.max(dur, segs.get(segs.size() - 1).end()));
        String hint = DraftBuilder.cut(body.dishHint(), 60);
        return jobs.start(uid, "VIDEO", "받아 적은 말을 읽는 중",
                job -> speechResult(job, uid, segs, seconds, hint, left(uid, AiUsageService.IMPORT_VIDEO), false), () -> {});
    }

    private ExtractDtos.Result speechResult(ExtractJobs.Job job, long uid, List<Transcriber.Segment> segs, int seconds, String hint,
                                            int remaining, boolean counted) {
        job.stage("받아 적은 말에서 재료와 순서를 나누는 중", 70);
        SpeechRecipe.Result sr = SpeechRecipe.parse(segs, name -> dictionary != null && dictionary.ready() ? dictionary.matchSlug(name) : null);
        if (sr.ingredients().size() < 2 || sr.steps().isEmpty())
            return speechFallback(job, uid, hint, "받아 적은 말에서 재료와 순서를 충분히 찾지 못했어요");

        String title = hint.length() >= 2 ? hint : null;
        if (title == null) for (Transcriber.Segment s : segs) {
            java.util.regex.Matcher m = DISH_SAID.matcher(s.text() == null ? "" : s.text());
            if (m.find()) { title = m.group(1).strip(); break; }
        }
        if (title == null || title.length() < 2) title = "영상에서 받아 적은 레시피";
        List<RecipeImporter.DraftIngredient> ings = sr.ingredients().stream()
                .map(i -> new RecipeImporter.DraftIngredient(i.name(), i.household() == null ? "" : i.household(), RecipeImporter.gramsOf(i.household()), null)).toList();
        List<RecipeImporter.DraftStep> steps = new ArrayList<>();
        for (int i = 0; i < sr.steps().size(); i++) steps.add(new RecipeImporter.DraftStep(i + 1, sr.steps().get(i).text(), sr.steps().get(i).timerSeconds()));
        RecipeImporter.Draft draft = new RecipeImporter.Draft(title, null, sr.servings(), Math.max(1, seconds / 60), null, null, null, ings, steps, null, null);
        List<ExtractDtos.IngredientMeta> im = sr.ingredients().stream()
                .map(i -> new ExtractDtos.IngredientMeta(i.name(), "SPOKEN", i.atSecond(), null, null)).toList();
        List<ExtractDtos.StepMeta> sm = new ArrayList<>();
        for (int i = 0; i < sr.steps().size(); i++) sm.add(new ExtractDtos.StepMeta(i + 1, "SPOKEN", sr.steps().get(i).startSecond()));

        job.stage("솥담에 같은 요리가 있는지 찾는 중", 85);
        List<ExtractDtos.Similar> similar = title.equals("영상에서 받아 적은 레시피") ? List.of() : similar(uid, title);
        long noAmount = sr.ingredients().stream().filter(i -> i.household() == null).count();
        List<String> warnings = new ArrayList<>();
        warnings.add((counted ? "AI 없이 영상 속 말만 받아 적어 규칙으로 나눴어요" : "이 기기 안에서 영상 속 말을 받아 적어 규칙으로 나눴어요")
                + ". 화면은 보지 않아서, 말로 하지 않은 재료와 분량은 빠졌을 수 있어요");
        if (noAmount > 0) warnings.add("분량을 말하지 않은 재료 " + noAmount + "개는 분량을 비워 뒀어요");
        if (sr.servings() == null) warnings.add("몇 인분인지 말하지 않아 인분을 비워 뒀어요");
        warnings.add(counted ? "다 읽은 영상은 바로 지웠어요" : "영상은 서버로 보내지 않았어요");
        warnings.add("개인용으로만 저장돼요(공개·판매 불가)");
        int withAmount = sr.ingredients().size() - (int) noAmount;
        int conf = Math.min(75, 40 + (int) Math.round(35.0 * withAmount / sr.ingredients().size()));
        return new ExtractDtos.Result(draft, "VIDEO", "VIDEO", conf, List.of(), link(im), sm, List.of(), List.of(), similar, warnings,
                new ExtractDtos.VideoInfo(seconds, 0, true), null, false, counted, remaining, false, null, nutrition(draft));
    }

    private ExtractDtos.Result speechFallback(ExtractJobs.Job job, long uid, String hint, String why) {
        if (hint.length() < 2) throw ApiException.invalid(why + ". 요리 이름을 적어 다시 해 주시면 솥담의 같은 요리 레시피로 초안을 만들어요");
        return fromSotdam(job, uid, hint, "VIDEO", "VIDEO", null, null, false, List.of(why + "(" + NO_AI + "). 적은 요리 이름으로 솥담 레시피를 찾아 초안을 만들었어요"));
    }

    /** 영상 링크(AI 없이): 설명란의 레시피 페이지 → 설명란 글 → 솥담의 같은 요리 */
    private ExtractDtos.Result runLinkRules(ExtractJobs.Job job, long uid, VideoLink.Parsed p, String hint) {
        job.stage("영상 제목과 설명란을 읽는 중", 10);
        LinkMetadata.Meta meta = links.fetch(p);
        RecipeImporter.Draft found = null;
        String linkedUrl = null;
        List<String> urls = VideoLink.recipeLinks(meta.description(), 3);
        if (!urls.isEmpty()) {
            job.stage("설명란의 레시피 링크를 읽는 중", 30);
            for (String u : urls) {
                try {
                    RecipeImporter.Draft d = importer.fromUrl(u).draft();
                    if (d != null && !d.ingredients().isEmpty()) { found = d; linkedUrl = u; break; }
                } catch (Exception ignored) { /* 레시피가 없는 페이지 — 다음 링크 */ }
            }
        }
        boolean fromDescription = false;
        if (found == null && meta.hasDescription()) {
            job.stage("설명란에서 재료와 순서를 나누는 중", 50);
            try {
                RecipeImporter.Draft d = importer.fromText(DraftBuilder.cut(meta.description(), 8000)).draft();
                if (d != null && d.ingredients().size() >= 2) { found = d; fromDescription = true; }
            } catch (Exception ignored) { /* 재료 목록이 없는 설명란 */ }
        }
        ExtractDtos.LinkInfo info = new ExtractDtos.LinkInfo(p.platform(), p.canonicalUrl(), meta.hasDescription(), linkedUrl, false);
        if (found == null) {
            String dish = hint.length() >= 2 ? hint : DraftBuilder.cut(meta.title(), 60);
            if (dish.length() < 2)
                throw ApiException.invalid("지금은 AI 없이 동작해요. 영상 설명에서 레시피를 찾지 못했으니 요리 이름을 적어 주세요");
            return fromSotdam(job, uid, dish, "LINK", "LINK", p.canonicalUrl(), info, false,
                    List.of("영상 설명란에 재료 목록이 없어 솥담의 같은 요리 레시피로 초안을 만들었어요(" + NO_AI + ")"));
        }
        String ev = fromDescription ? "DESCRIPTION" : "TEXT";
        String title = (fromDescription || found.title().isBlank()) && !meta.title().isBlank() ? DraftBuilder.cut(meta.title(), 120) : found.title();
        RecipeImporter.Draft draft = new RecipeImporter.Draft(title, found.summary(), found.servings(), found.minutes(), found.category(), found.country(),
                found.course(), found.ingredients(), found.steps(), null, p.canonicalUrl());
        List<ExtractDtos.IngredientMeta> im = draft.ingredients().stream().map(i -> new ExtractDtos.IngredientMeta(i.name(), ev, null, null, null)).toList();
        List<ExtractDtos.StepMeta> sm = draft.steps().stream().map(s -> new ExtractDtos.StepMeta(s.order(), ev, null)).toList();
        List<String> warnings = new ArrayList<>();
        warnings.add(fromDescription ? "영상 설명란에 적힌 재료와 순서를 규칙으로 나눴어요" : "설명란에 연결된 레시피 페이지의 재료와 분량을 그대로 읽었어요");
        warnings.add("AI 없이 읽어서 영상 장면은 보지 않았어요. 빠진 재료나 순서가 없는지 확인해 주세요");
        warnings.add("영상은 내려받지 않고 공개된 제목 · 설명란만 읽었어요. 원본 링크를 함께 저장해요");
        warnings.add("개인용으로만 저장돼요(공개·판매 불가)");
        return new ExtractDtos.Result(draft, "LINK", "LINK", fromDescription ? 70 : 85, List.of(), link(im), sm, List.of(), List.of(),
                similar(uid, title), warnings, null, info, false, false, left(uid, AiUsageService.IMPORT_IMAGE), false, null, nutrition(draft));
    }

    // ═════════════════════════ 공통 ═════════════════════════

    /** 초안의 재료 · 추정 분량으로 영양을 계산한다(재료 사전 기준). 계산에 들어간 재료가 없거나 사전이 준비 중이면 null */
    ExtractDtos.NutritionEstimate nutrition(RecipeImporter.Draft d) {
        if (dictionary == null || !dictionary.ready() || d == null || d.ingredients() == null || d.ingredients().isEmpty()) return null;
        try {
            List<DiscoveryDtos.AnalyzeLine> lines = d.ingredients().stream()
                    .map(i -> new DiscoveryDtos.AnalyzeLine(i.name(), i.grams(), i.household())).toList();
            DiscoveryDtos.NutritionAnalysis a = dictionary.analyze(lines, d.servings());
            long used = a.lines().stream().filter(l -> l.matched() != null && l.grams() > 0).count();
            if (used == 0) return null;
            int coverage = (int) Math.round(used * 100.0 / a.lines().size());
            return new ExtractDtos.NutritionEstimate(a.perServing(), a.totals(), coverage, a.unmatched(), a.allergens(), a.source());
        } catch (RuntimeException e) {
            log.debug("영양 추정 실패: {}", e.toString());
            return null;
        }
    }

    /** 재료를 솥담 재료 사전과 잇는다(사전이 아직 준비 중이면 그대로) */
    List<ExtractDtos.IngredientMeta> link(List<ExtractDtos.IngredientMeta> in) {
        if (dictionary == null || !dictionary.ready()) return in;
        List<ExtractDtos.IngredientMeta> out = new ArrayList<>();
        for (ExtractDtos.IngredientMeta m : in) {
            try {
                out.add(dictionary.match(m.name()).map(i -> m.withMatch(i.slug(), i.name())).orElse(m));
            } catch (RuntimeException e) {
                out.add(m);
            }
        }
        return out;
    }

    private static ApiException unreadable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_UNAVAILABLE", "레시피를 읽지 못했어요. 잠시 뒤 다시 시도하거나 다른 사진·영상으로 해 주세요");
    }

    private int left(long uid, String key) {
        AiUsageService.Use u = usage.usage(uid, key);
        return Math.max(0, u.limit() - u.used());
    }

    /** 솥담에 있는 같은 요리(이름이 충분히 비슷한 것만, 3개까지) */
    List<ExtractDtos.Similar> similar(long uid, String title) {
        try {
            List<RecipeDtos.RecipeCard> cards = readTx.execute(s -> recipes.suggest(title, 6, uid));
            List<ExtractDtos.Similar> out = new ArrayList<>();
            if (cards != null) for (RecipeDtos.RecipeCard c : cards)
                if (out.size() < 3 && sameDish(title, c.title())) out.add(new ExtractDtos.Similar(c.id(), c.slug(), c.title()));
            return out;
        } catch (Exception e) {
            log.warn("비슷한 레시피 찾기 실패: {}", e.getClass().getSimpleName());
            return List.of();
        }
    }

    /** '김치찌개' ↔ '돼지고기 김치찌개'처럼 한쪽이 다른 쪽을 품거나, 두 글자 묶음이 60% 이상 겹치면 같은 요리로 본다 */
    static boolean sameDish(String a, String b) {
        String x = a.replaceAll("[\\s()\\[\\]·,.-]", "").toLowerCase(java.util.Locale.ROOT);
        String y = b.replaceAll("[\\s()\\[\\]·,.-]", "").toLowerCase(java.util.Locale.ROOT);
        if (x.length() < 2 || y.length() < 2) return false;
        if (x.contains(y) || y.contains(x)) return true;
        Set<String> bx = new java.util.HashSet<>(), by = new java.util.HashSet<>();
        for (int i = 0; i + 1 < x.length(); i++) bx.add(x.substring(i, i + 2));
        for (int i = 0; i + 1 < y.length(); i++) by.add(y.substring(i, i + 2));
        Set<String> both = new java.util.HashSet<>(bx);
        both.retainAll(by);
        return 2.0 * both.size() / (bx.size() + by.size()) >= 0.6;
    }

    // ═════════════════════════ 지시문 · 스키마 ═════════════════════════

    static String observeSystem(String lang) {
        return """
                너는 음식 사진을 분석하는 숙련된 요리사야. 레시피를 만들기 전에, 사진에서 실제로 보이는 사실만 꼼꼼히 관찰해 기록한다. 보이지 않는 것은 적지 않는다.
                - kind: 사진 종류. DISH(완성된 요리나 조리 중인 모습), WRITTEN(손글씨 메모 · 요리책 · 레시피 카드 · 화면 캡처처럼 글로 적힌 레시피),
                  PACKAGE(가공식품 포장에 적힌 조리법), INGREDIENTS(조리 전 재료만), NOT_FOOD(음식 · 레시피와 관계없음). 여러 장이 섞이면 레시피 정보가 가장 많은 쪽.
                - quality: GOOD · BLURRY(흐림) · DARK(어두움) · PARTIAL(일부만 보임).
                - imageNotes: 사진마다 무엇이 보이는지 한 줄씩(사진 순서대로).
                - writtenText: 사진 속 글자를 보이는 그대로 옮긴다. 줄바꿈 · 번호 · 분량 · 단위(1T, 1t, 1C, 종이컵, g 등)를 바꾸지 말 것. 읽을 수 없는 글자는 □. 여러 장이면 사진 순서대로 잇는다. 글이 없으면 빈 문자열.
                - dishCandidates: 요리 이름 후보 최대 3개, 확신도(0~100) 높은 순. reason 에는 근거가 된 보이는 특징(국물 색 · 고명 · 그릇 · 썬 모양 · 익힌 정도)을 쓴다.
                  일반적인 요리 이름을 쓰고 가게 · 상표 이름은 쓰지 않는다. 확신도는 정직하게: 비슷한 요리가 여럿이면 낮춘다.
                - cuisine: 어느 나라 · 지역 요리로 보이는지.
                - visibleIngredients: 눈에 보이는 재료만. form 에 썬 모양 · 크기 · 상태(채썰기, 깍둑썰기 약 1.5cm, 어슷썰기, 다짐, 통째, 데침, 튀김옷 등),
                  amountHint 에 그릇 크기와 비교한 양(예: '양파 1/2개쯤', '한 줌').
                - cookingMarks: 조리 흔적과 그로부터 알 수 있는 조리법(센 불에 볶은 그을림, 국물이 맑음/탁함, 기름 윤기, 바삭한 튀김옷, 찐 듯한 수분, 오븐 갈색 등).
                - seasoningClues: 색 · 윤기 · 고명에서 보이는 양념 단서(고춧가루 붉은 기름, 간장 색, 참깨, 참기름 윤기, 설탕 시럽 광택 등).
                - servings: 보이는 양이 몇 인분인지(모르면 0). vessel: 그릇 종류와 지름 추정.
                """ + AiLang.instruction(lang);
    }

    static String recipeSystem(String kind, String lang) {
        String common = """
                출력 규칙:
                - ingredients: name 은 재료 이름만(분량 빼고). amount 는 가정용 계량(큰술 · 작은술 · 컵 · g · ml · 개 · 쪽 · 줌). grams 는 그램 추정치(모르면 0).
                  evidence: TEXT(사진 속 글에 적혀 있음) · SEEN(사진에 보임) · ESTIMATED(보이지 않아 추정). note: 썬 모양이나 원문 풀이 등 짧게(없으면 빈 문자열).
                - steps: 한 단계에 한 동작. 불 세기 · 시간 · 눈으로 확인하는 기준(예: '양파가 투명해질 때까지 약 3분')을 넣는다. timerSeconds 는 기다리는 시간(초, 없으면 0). evidence 는 재료와 같은 뜻.
                - category: COOKING · BAKING · FERMENTATION. servings · minutes 는 정수(모르면 0).
                - confidence: 이 레시피가 사진 속 요리 · 원문과 얼마나 같을지 0~100 으로 정직하게.
                - tips: 따라 할 때 맛을 맞추는 요령 최대 4개(예: '간장은 절반만 넣고 맛을 보며 더하기').
                - 덜 익히면 위험한 재료(닭 · 돼지 · 다진 고기 · 달걀 · 조개)는 충분히 익히는 기준을 단계에 넣는다.
                """;
        String body = switch (kind) {
            case "WRITTEN", "PACKAGE" -> """
                    너는 손글씨 · 요리책 · 포장 사진에서 레시피를 옮겨 적는 도우미야. 관찰 기록의 writtenText 를 사진과 한 글자씩 대조해 정확히 옮긴다.
                    - 적힌 재료 · 분량 · 순서는 바꾸거나 보태지 않는다(evidence=TEXT). 분량이 적혀 있지 않으면 amount 는 빈 문자열.
                    - 줄임말 · 옛 단위(1T, 1t, 1C, 종이컵, 밥숟가락 등)는 amount 에 원문 그대로 두고 note 에 풀이(예: '1T = 1큰술').
                    - 순서를 이해하는 데 꼭 필요한데 적혀 있지 않은 것만 최소한으로 보충하고 evidence=ESTIMATED, note 에 '원문에 없음'.
                    - 번호 · 줄바꿈을 따라 단계를 나눈다. 적힌 문장의 뜻은 그대로 두고 맞춤법만 다듬는다.
                    - 제목이 적혀 있으면 그대로, 없으면 재료로 알 수 있는 요리 이름.
                    """;
            case "INGREDIENTS" -> """
                    너는 가정 요리 레시피 개발자야. 사진 속 재료를 주재료로 쓰는 가장 어울리는 가정 요리 하나를 고르고 레시피를 만든다.
                    - 사진에 보이는 재료는 evidence=SEEN, 더 필요한 양념 · 재료는 evidence=ESTIMATED.
                    """;
            default -> """
                    너는 가정 요리 레시피 개발자야. 관찰 기록과 사진을 근거로, 사진 속 요리를 집에서 최대한 똑같이 재현할 수 있는 레시피를 거꾸로 설계한다.
                    1) 요리: 사용자가 알려 준 이름이 있으면 그 요리로 만든다. 없으면 관찰 기록의 1순위 후보.
                    2) 재료: 사진에 보이는 재료는 빠짐없이 evidence=SEEN 으로 넣고 썬 모양 · 크기를 note 에. 보이지 않지만 이 요리에 꼭 필요한 양념 · 육수 · 기름은 evidence=ESTIMATED.
                       보이는 양과 인분에 맞춰 분량을 구체적인 숫자로(‘적당량’은 소금 · 후추처럼 정말 취향일 때만). 양념 색 · 윤기 단서로 양념 비율을 맞춘다.
                    3) 순서: 손질 → 밑간 · 육수 → 가열 → 마무리. 관찰된 조리 흔적(그을림 · 국물 농도 · 튀김옷 등)이 나오도록 불 세기와 시간을 정한다.
                    4) 사진과 다를 수 있는 부분(맵기 · 간)은 tips 에서 맛을 보며 조절하도록 안내한다.
                    """;
        };
        return body + common + AiLang.instruction(lang);
    }

    static String videoSystem(String lang) {
        return """
                너는 요리 영상을 보고 레시피를 받아 적는 전문가야. 입력은 영상에서 장면이 바뀌는 곳 위주로 뽑은 장면(각각 영상 속 시각)과, 영상 속 말을 받아 적은 글([분:초] 시각)이다.
                근거의 우선순위: 말로 한 분량(SPOKEN) > 화면 자막 · 글(TEXT) > 화면에 보이는 양(SEEN) > 일반적인 비율로 추정(ESTIMATED).
                - isCooking: 요리 과정이나 레시피가 담긴 영상이면 true.
                - dishCandidates: 요리 이름 후보 최대 3개(확신도 0~100, 근거).
                - ingredients: 영상에 나온 재료를 양념까지 빠짐없이. 같은 재료를 여러 번 넣으면 한 줄로 합쳐 총량을 쓰고 note 에 나눠 넣는 시점(예: '볶을 때 1큰술 + 마무리 1큰술').
                  amount 는 말 · 자막의 숫자와 단위를 그대로(예: '2큰술', '종이컵 1컵'). '밥숟가락' · '한 꼬집' 같은 말은 그대로 두고 note 에 계량 풀이.
                  grams 는 그램 추정치(모르면 0). atSecond: 그 재료를 처음 넣는 시각(초, 모르면 -1).
                - 장면에 계량스푼 · 계량컵 · 저울 · 타이머 · 포장 라벨의 숫자가 보이면 꼼꼼히 읽어 분량 · 시간 근거로 쓴다(evidence=TEXT). 말과 다르면 말을 우선하고 note 에 화면 값을 적는다.
                - 받아 적은 글에는 비슷한 발음으로 잘못 적힌 말이 있을 수 있다. 장면과 맞춰 바로잡는다(예: '진간장'이 '친간장'으로 적힘).
                - steps: 영상의 실제 순서대로 한 단계에 한 동작. startSecond 는 그 단계가 시작되는 시각(초, 모르면 -1). 불 세기 · 시간 · 상태 기준을 말이나 화면에서 찾아 넣는다.
                  timerSeconds 는 기다리는 시간(초, 없으면 0). 영상에 없는 단계는 지어내지 않되, 빠지면 따라 할 수 없는 연결 동작만 evidence=ESTIMATED.
                - 받아 적은 글이 없으면 장면과 화면 글자만으로 판단한다(분량은 대부분 SEEN · ESTIMATED).
                - servings · minutes: 말이나 화면에서 알 수 있으면 그 값, 아니면 추정(모르면 0). category: COOKING · BAKING · FERMENTATION.
                - confidence: 이 레시피가 영상 내용과 얼마나 같을지 0~100 으로 정직하게.
                - tips: 영상에서 강조한 요령 최대 4개.
                - 덜 익히면 위험한 재료(닭 · 돼지 · 다진 고기 · 달걀 · 조개)는 충분히 익히는 기준을 단계에 넣는다.
                - 사람 얼굴이나 이름 · 채널 이름은 적지 않는다.
                """ + AiLang.instruction(lang);
    }

    static String linkSystem(String lang) {
        return """
                너는 요리 영상의 공개 정보(제목 · 설명란 또는 캡션 · 대표 장면 · 유튜브는 영상 중간 장면 몇 장 · 설명란에 연결된 레시피 페이지)로 레시피를 정리하는 도우미야. 영상 자체는 볼 수 없다.
                근거: TEXT(연결된 레시피 페이지에 적힘) · DESCRIPTION(설명란 · 캡션에 적힘) · SEEN(대표 · 중간 장면에 보임) · ESTIMATED(어디에도 없어 일반적인 비율로 추정).
                - 중간 장면은 영상 순서(약 25% → 50% → 75%)대로다. 보이는 재료 · 썬 모양 · 조리 상태로 순서와 조리법을 맞춘다.
                - isRecipe: 요리 · 레시피 영상으로 보이면 true. 설명란이 광고 · 인사뿐이어도 제목이 요리면 true.
                - 설명란 · 연결된 페이지에 적힌 재료와 분량은 바꾸지 말고 그대로 옮긴다. 둘이 다르면 설명란(영상 주인이 쓴 것)을 우선하고 note 에 다른 값을 적는다.
                - 설명란에 없는 재료 · 분량을 보충할 때는 evidence=ESTIMATED. 이 요리에 꼭 필요한 것만 넣고 지어내지 않는다.
                - 단계가 설명란에 없으면 이 요리의 일반적인 순서로 짧게 쓰고 evidence=ESTIMATED.
                - 해시태그 · 광고 문구 · 구매 링크 · 채널 홍보는 무시한다. 사람 · 채널 이름은 적지 않는다.
                - ingredients: name 은 재료 이름만, amount 는 가정용 계량, grams 는 그램 추정치(모르면 0), note 짧게.
                - steps: 한 단계에 한 동작, 불 세기 · 시간 · 상태 기준. timerSeconds(초, 없으면 0).
                - dishCandidates: 요리 이름 후보 최대 3개(확신도 0~100). category: COOKING · BAKING · FERMENTATION. servings · minutes 정수(모르면 0).
                - confidence: 영상 속 실제 레시피와 얼마나 같을지 0~100 으로 정직하게(설명란에 분량이 없으면 낮게).
                - 덜 익히면 위험한 재료(닭 · 돼지 · 다진 고기 · 달걀 · 조개)는 충분히 익히는 기준을 단계에 넣는다.
                """ + AiLang.instruction(lang);
    }

    private static Map<String, Object> props(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    private static final Map<String, Object> CANDIDATE = ClaudeClient.obj(props("name", ClaudeClient.str(), "confidence", ClaudeClient.integer(), "reason", ClaudeClient.str()));

    static final Map<String, Object> OBSERVE_SCHEMA = ClaudeClient.obj(props(
            "kind", ClaudeClient.oneOf("DISH", "WRITTEN", "PACKAGE", "INGREDIENTS", "NOT_FOOD"),
            "quality", ClaudeClient.oneOf("GOOD", "BLURRY", "DARK", "PARTIAL"),
            "imageNotes", ClaudeClient.arr(ClaudeClient.str()),
            "writtenText", ClaudeClient.str(),
            "dishCandidates", ClaudeClient.arr(CANDIDATE),
            "cuisine", ClaudeClient.str(),
            "visibleIngredients", ClaudeClient.arr(ClaudeClient.obj(props("name", ClaudeClient.str(), "form", ClaudeClient.str(), "amountHint", ClaudeClient.str()))),
            "cookingMarks", ClaudeClient.arr(ClaudeClient.str()),
            "seasoningClues", ClaudeClient.arr(ClaudeClient.str()),
            "servings", ClaudeClient.integer(),
            "vessel", ClaudeClient.str()));

    static final Map<String, Object> RECIPE_SCHEMA = ClaudeClient.obj(props(
            "title", ClaudeClient.str(),
            "summary", ClaudeClient.str(),
            "servings", ClaudeClient.integer(),
            "minutes", ClaudeClient.integer(),
            "category", ClaudeClient.oneOf("COOKING", "BAKING", "FERMENTATION"),
            "ingredients", ClaudeClient.arr(ClaudeClient.obj(props("name", ClaudeClient.str(), "amount", ClaudeClient.str(), "grams", ClaudeClient.integer(),
                    "evidence", ClaudeClient.oneOf("TEXT", "SEEN", "ESTIMATED"), "note", ClaudeClient.str()))),
            "steps", ClaudeClient.arr(ClaudeClient.obj(props("text", ClaudeClient.str(), "timerSeconds", ClaudeClient.integer(),
                    "evidence", ClaudeClient.oneOf("TEXT", "SEEN", "ESTIMATED")))),
            "tips", ClaudeClient.arr(ClaudeClient.str()),
            "confidence", ClaudeClient.integer()));

    static final Map<String, Object> VIDEO_SCHEMA = ClaudeClient.obj(props(
            "isCooking", ClaudeClient.bool(),
            "dishCandidates", ClaudeClient.arr(CANDIDATE),
            "title", ClaudeClient.str(),
            "summary", ClaudeClient.str(),
            "servings", ClaudeClient.integer(),
            "minutes", ClaudeClient.integer(),
            "category", ClaudeClient.oneOf("COOKING", "BAKING", "FERMENTATION"),
            "ingredients", ClaudeClient.arr(ClaudeClient.obj(props("name", ClaudeClient.str(), "amount", ClaudeClient.str(), "grams", ClaudeClient.integer(),
                    "evidence", ClaudeClient.oneOf("SPOKEN", "TEXT", "SEEN", "ESTIMATED"), "atSecond", ClaudeClient.integer(), "note", ClaudeClient.str()))),
            "steps", ClaudeClient.arr(ClaudeClient.obj(props("text", ClaudeClient.str(), "timerSeconds", ClaudeClient.integer(),
                    "startSecond", ClaudeClient.integer(), "evidence", ClaudeClient.oneOf("SPOKEN", "TEXT", "SEEN", "ESTIMATED")))),
            "tips", ClaudeClient.arr(ClaudeClient.str()),
            "confidence", ClaudeClient.integer()));

    static final Map<String, Object> LINK_SCHEMA = ClaudeClient.obj(props(
            "isRecipe", ClaudeClient.bool(),
            "dishCandidates", ClaudeClient.arr(CANDIDATE),
            "title", ClaudeClient.str(),
            "summary", ClaudeClient.str(),
            "servings", ClaudeClient.integer(),
            "minutes", ClaudeClient.integer(),
            "category", ClaudeClient.oneOf("COOKING", "BAKING", "FERMENTATION"),
            "ingredients", ClaudeClient.arr(ClaudeClient.obj(props("name", ClaudeClient.str(), "amount", ClaudeClient.str(), "grams", ClaudeClient.integer(),
                    "evidence", ClaudeClient.oneOf("TEXT", "DESCRIPTION", "SEEN", "ESTIMATED"), "note", ClaudeClient.str()))),
            "steps", ClaudeClient.arr(ClaudeClient.obj(props("text", ClaudeClient.str(), "timerSeconds", ClaudeClient.integer(),
                    "evidence", ClaudeClient.oneOf("TEXT", "DESCRIPTION", "SEEN", "ESTIMATED")))),
            "tips", ClaudeClient.arr(ClaudeClient.str()),
            "confidence", ClaudeClient.integer()));

    static final Map<String, Object> REFINE_SCHEMA = ClaudeClient.obj(props(
            "title", ClaudeClient.str(),
            "summary", ClaudeClient.str(),
            "servings", ClaudeClient.integer(),
            "minutes", ClaudeClient.integer(),
            "category", ClaudeClient.oneOf("COOKING", "BAKING", "FERMENTATION"),
            "method", ClaudeClient.obj(props("style", ClaudeClient.str(), "techniques", ClaudeClient.arr(ClaudeClient.str()), "heatProfile", ClaudeClient.str(),
                    "keyPoints", ClaudeClient.arr(ClaudeClient.str()), "equipment", ClaudeClient.arr(ClaudeClient.str()))),
            "ingredients", ClaudeClient.arr(ClaudeClient.obj(props("name", ClaudeClient.str(), "amount", ClaudeClient.str(), "grams", ClaudeClient.integer(),
                    "prep", ClaudeClient.str(), "evidence", ClaudeClient.oneOf("SPOKEN", "TEXT", "DESCRIPTION", "SEEN", "ESTIMATED"),
                    "atSecond", ClaudeClient.integer(), "note", ClaudeClient.str()))),
            "steps", ClaudeClient.arr(ClaudeClient.obj(props("text", ClaudeClient.str(), "timerSeconds", ClaudeClient.integer(),
                    "heat", ClaudeClient.oneOf("NONE", "LOW", "MEDIUM_LOW", "MEDIUM", "MEDIUM_HIGH", "HIGH"), "cue", ClaudeClient.str(),
                    "startSecond", ClaudeClient.integer(), "evidence", ClaudeClient.oneOf("SPOKEN", "TEXT", "DESCRIPTION", "SEEN", "ESTIMATED")))),
            "tips", ClaudeClient.arr(ClaudeClient.str()),
            "confidence", ClaudeClient.integer()));
}
