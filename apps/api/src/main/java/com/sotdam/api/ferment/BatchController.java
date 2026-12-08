package com.sotdam.api.ferment;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * 발효 기록(배치 관리를 쉬운 말로). 레시피의 advanced 항목 "timeline"
 * ("0:재료 섞기|2:하루 두 번 저어 주기|7:걸러요" 형식) 또는 직접 적은 일정에서 날짜별 할 일을 만든다.
 * v3: 종류·OG·목표 FG·통계(도수·발효도·당 1/3 분해·흐름·온도 경고)·pH·사진·스타터 먹이 주기·단계 완료·별점.
 */
@RestController
@RequestMapping("/api/v1/me/batches")
public class BatchController {
    public interface Repo extends JpaRepository<FermentBatch, Long> {
        List<FermentBatch> findByUserIdOrderByStartedAtDesc(Long userId);
        long countByUserIdAndStatus(Long userId, String status);
        List<FermentBatch> findByStatus(String status);
        java.util.Optional<FermentBatch> findByDeviceTokenHash(String deviceTokenHash); // v4(S2) 측정 기기
    }

    public record TimelineView(String at, String text, boolean done) {}
    public record LogView(String at, Double tempC, Double gravity, Double ph, String note, String photoUrl, String kind) {}
    public record BatchView(long id, String name, Long recipeId, String startedAt, long day, NextAction nextAction,
                            List<TimelineView> timeline, List<LogView> logs, String status,
                            String kind, Double og, Double targetFg, BatchStats.Stats stats, Integer feedEveryHours, String nextFeedAt,
                            Integer rating, String finishNote,
                            // v4(S2) 스타일 가이드·범위 비교·측정 기기 연결
                            String style, com.sotdam.api.brew.FermentStyles.Check styleCheck, Boolean deviceConnected) {}
    /** code: 서버가 만든 문장이면 고정 열쇠(FEED = 발효종 먹이 주기), 타임라인 항목이면 null */
    public record NextAction(String at, String text, String code) {
        public NextAction(String at, String text) { this(at, text, null); }
    }

    /** 정적 view(홈 화면 continueBatch)에서도 사진 서명 URL을 만들 수 있게 */
    private static volatile StorageService storageRef;

    private final Repo repo;
    private final RecipeRepository recipes;
    private final UserRepository users;
    private final EntitlementService entitlements;
    private final StorageService storage;

    public BatchController(Repo repo, RecipeRepository recipes, UserRepository users, EntitlementService entitlements, StorageService storage) {
        this.repo = repo;
        this.recipes = recipes;
        this.users = users;
        this.entitlements = entitlements;
        this.storage = storage;
        storageRef = storage;
    }

    public static BatchView view(FermentBatch b) {
        Instant now = Instant.now();
        var timeline = b.timeline().stream()
                .map(t -> new TimelineView(t.at(), t.text(), t.done() || Instant.parse(t.at()).isBefore(now.minus(Duration.ofHours(12)))))
                .toList();
        NextAction next = timeline.stream().filter(t -> !t.done()).findFirst().map(t -> new NextAction(t.at(), t.text())).orElse(null);
        if ("ACTIVE".equals(b.getStatus()) && b.getNextFeedAt() != null && (next == null || b.getNextFeedAt().isBefore(Instant.parse(next.at()))))
            next = new NextAction(b.getNextFeedAt().toString(), "발효종에 먹이를 줘요", "FEED");
        long day = ChronoUnit.DAYS.between(b.getStartedAt().atZone(Months.KST).toLocalDate(), Months.today()) + 1;
        StorageService st = storageRef;
        List<FermentBatch.Log> raw = b.logs();
        List<LogView> logs = raw.stream().map(l -> new LogView(l.at(), l.tempC(), l.gravity(), l.ph(), l.note(),
                l.photoUploadId() == null || st == null ? null : st.urlForId(l.photoUploadId()).orElse(null),
                l.kind() == null ? "LOG" : l.kind())).toList();
        String kind = b.getKind() == null ? "OTHER" : b.getKind();
        BatchStats.Stats stats = BatchStats.compute(kind, b.getOg(), b.getTargetFg(), raw);
        return new BatchView(b.getId(), b.getName(), b.getRecipeId(), b.getStartedAt().toString(), day, next, timeline, logs, b.getStatus(),
                kind, b.getOg(), b.getTargetFg(), stats, b.getFeedEveryHours(),
                b.getNextFeedAt() == null ? null : b.getNextFeedAt().toString(), b.getRating(), b.getFinishNote(),
                b.getStyle(), com.sotdam.api.brew.BrewBatches.styleCheck(b, stats), b.getDeviceTokenHash() != null);
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<BatchView> list() { return repo.findByUserIdOrderByStartedAtDesc(CurrentUser.id()).stream().map(BatchController::view).toList(); }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public BatchView get(@PathVariable long id) { return view(own(id)); }

    public record TimelineInput(Double afterDays, String text) {}
    public record CreateBody(String name, Long recipeId, String startedAt, String kind, Double og, Double targetFg, Integer feedEveryHours,
                             List<TimelineInput> timeline) {}

    @PostMapping
    @Transactional
    public BatchView create(@RequestBody CreateBody b) {
        long uid = CurrentUser.id();
        int limit = entitlements.limits(uid).activeBatches();
        if (repo.countByUserIdAndStatus(uid, "ACTIVE") >= limit) throw ApiException.limit("무료로는 발효 기록을 " + limit + "개까지 동시에 할 수 있어요");
        if (b.name() == null || b.name().isBlank()) throw ApiException.invalid("병 이름을 적어 주세요");
        if (b.name().length() > 120) throw ApiException.invalid("병 이름은 120자까지예요");
        String kind = b.kind() == null || b.kind().isBlank() ? "OTHER" : b.kind();
        if (!BatchStats.KINDS.contains(kind)) throw ApiException.invalid("알 수 없는 배치 종류예요: " + kind);
        checkGravity(b.og(), "처음 비중");
        checkGravity(b.targetFg(), "목표 비중");
        if (b.og() != null && b.targetFg() != null && b.targetFg() > b.og()) throw ApiException.invalid("목표 비중은 처음 비중보다 작아야 해요");
        Integer feedEvery = b.feedEveryHours();
        if (feedEvery == null && "SOURDOUGH_STARTER".equals(kind)) feedEvery = 24;
        if (feedEvery != null && (feedEvery < 1 || feedEvery > 168)) throw ApiException.invalid("먹이 주기는 1~168시간이에요");
        Instant start;
        try { start = b.startedAt() == null ? Instant.now() : Instant.parse(b.startedAt()); }
        catch (Exception e) { throw ApiException.invalid("시작 시각 형식이 올바르지 않아요(ISO-8601)"); }

        List<FermentBatch.TimelineItem> timeline = new ArrayList<>();
        if (b.recipeId() != null) {
            Recipe r = recipes.findById(b.recipeId()).orElseThrow(() -> ApiException.notFound("레시피"));
            if (r.isAdultOnly() && !users.findById(uid).map(u -> u.isAdultVerified()).orElse(false)) throw ApiException.adultRequired();
            String spec = r.getAdvanced() == null ? null : r.getAdvanced().get("timeline");
            if (spec != null && (b.timeline() == null || b.timeline().isEmpty())) for (String part : spec.split("\\|")) {
                String[] kv = part.split(":", 2);
                if (kv.length == 2) timeline.add(new FermentBatch.TimelineItem(start.plus(Duration.ofDays(Long.parseLong(kv[0].trim()))).toString(), kv[1].trim(), false, null));
            }
        }
        if (b.timeline() != null && !b.timeline().isEmpty()) {
            if (b.timeline().size() > 50) throw ApiException.invalid("일정은 50개까지 적을 수 있어요");
            for (TimelineInput t : b.timeline()) {
                if (t == null || t.text() == null || t.text().isBlank() || t.text().length() > 200) throw ApiException.invalid("할 일을 1~200자로 적어 주세요");
                if (t.afterDays() == null || t.afterDays() < 0 || t.afterDays() > 3650) throw ApiException.invalid("며칠 뒤인지 0~3650 사이로 적어 주세요");
                timeline.add(new FermentBatch.TimelineItem(start.plus(Duration.ofMinutes(Math.round(t.afterDays() * 1440))).toString(), t.text().trim(), false, null));
            }
            timeline.sort((x, y) -> Instant.parse(x.at()).compareTo(Instant.parse(y.at())));
        }
        FermentBatch fb = new FermentBatch();
        fb.setUserId(uid); fb.setRecipeId(b.recipeId()); fb.setName(b.name().trim()); fb.setStartedAt(start); fb.setStatus("ACTIVE");
        fb.setKind(kind); fb.setOg(b.og()); fb.setTargetFg(b.targetFg()); fb.setFeedEveryHours(feedEvery);
        if (feedEvery != null) fb.setNextFeedAt(start.plus(Duration.ofHours(feedEvery)));
        fb.timeline(timeline);
        return view(repo.save(fb));
    }

    public record LogBody(Double tempC, Double gravity, String note, Double ph, String photoUploadId) {}

    @PostMapping("/{id}/logs")
    @Transactional
    public BatchView log(@PathVariable long id, @RequestBody LogBody b) {
        FermentBatch fb = own(id);
        checkGravity(b.gravity(), "비중");
        if (b.tempC() != null && (b.tempC() < -30 || b.tempC() > 100)) throw ApiException.invalid("온도는 -30~100°C 사이로 적어 주세요");
        if (b.ph() != null && (b.ph() < 0 || b.ph() > 14)) throw ApiException.invalid("pH는 0~14 사이예요");
        if (b.note() != null && b.note().length() > 1000) throw ApiException.invalid("메모는 1000자까지예요");
        String photo = b.photoUploadId() == null || b.photoUploadId().isBlank() ? null
                : storage.requireOwned(b.photoUploadId(), fb.getUserId(), "BATCH_PHOTO").getId();
        var logs = fb.logs();
        logs.add(new FermentBatch.Log(Instant.now().toString(), b.tempC(), b.gravity(), blankToNull(b.note()), b.ph(), photo, "LOG"));
        fb.logs(logs);
        return view(fb);
    }

    public record FeedBody(Double flourG, Double waterG, String note) {}

    /** 발효종 먹이 주기: 기록(kind=FEED)을 남기고 다음 먹이 시각을 다시 잡는다(알림은 주기마다 한 번) */
    @PostMapping("/{id}/feed")
    @Transactional
    public BatchView feed(@PathVariable long id, @RequestBody(required = false) FeedBody b) {
        FermentBatch fb = own(id);
        if (!"ACTIVE".equals(fb.getStatus())) throw ApiException.conflict("끝난 배치예요");
        Integer every = fb.getFeedEveryHours();
        if (every == null) {
            if (!"SOURDOUGH_STARTER".equals(fb.getKind())) throw ApiException.invalid("먹이 주기를 정한 배치(사워도우 발효종)에서만 쓸 수 있어요");
            every = 24;
            fb.setFeedEveryHours(every);
        }
        StringBuilder note = new StringBuilder("먹이 주기");
        if (b != null && b.flourG() != null) { if (b.flourG() < 0 || b.flourG() > 5000) throw ApiException.invalid("밀가루는 0~5000g이에요"); note.append(" · 밀가루 ").append(BatchStats.fmt(b.flourG())).append("g"); }
        if (b != null && b.waterG() != null) { if (b.waterG() < 0 || b.waterG() > 5000) throw ApiException.invalid("물은 0~5000g이에요"); note.append(" · 물 ").append(BatchStats.fmt(b.waterG())).append("g"); }
        if (b != null && b.note() != null && !b.note().isBlank()) { if (b.note().length() > 500) throw ApiException.invalid("메모는 500자까지예요"); note.append(" · ").append(b.note().trim()); }
        Instant now = Instant.now();
        var logs = fb.logs();
        logs.add(new FermentBatch.Log(now.toString(), null, null, note.toString(), null, null, "FEED"));
        fb.logs(logs);
        fb.setNextFeedAt(now.plus(Duration.ofHours(every)));
        fb.setFeedNotifiedAt(null);
        return view(fb);
    }

    @PostMapping("/{id}/timeline/{index}/done")
    @Transactional
    public BatchView stepDone(@PathVariable long id, @PathVariable int index) {
        FermentBatch fb = own(id);
        var t = fb.timeline();
        if (index < 0 || index >= t.size()) throw ApiException.notFound("일정");
        var it = t.get(index);
        t.set(index, new FermentBatch.TimelineItem(it.at(), it.text(), true, it.notified()));
        fb.timeline(t);
        return view(fb);
    }

    public record FinishBody(Integer rating, String note) {}

    @PostMapping("/{id}/finish")
    @Transactional
    public BatchView finish(@PathVariable long id, @RequestBody(required = false) FinishBody b) {
        FermentBatch fb = own(id);
        if (b != null && b.rating() != null && (b.rating() < 1 || b.rating() > 5)) throw ApiException.invalid("별점은 1~5예요");
        if (b != null && b.note() != null && b.note().length() > 1000) throw ApiException.invalid("메모는 1000자까지예요");
        fb.setStatus("DONE");
        fb.setFinishedAt(Instant.now());
        fb.setNextFeedAt(null);
        if (b != null) { fb.setRating(b.rating()); fb.setFinishNote(blankToNull(b.note())); }
        return view(fb);
    }

    private static void checkGravity(Double g, String what) {
        if (g != null && (g < 0.980 || g > 1.200)) throw ApiException.invalid(what + "은(는) 0.980~1.200 사이로 적어 주세요");
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    private FermentBatch own(long id) {
        FermentBatch fb = repo.findById(id).orElseThrow(() -> ApiException.notFound("발효 기록"));
        if (!fb.getUserId().equals(CurrentUser.id())) throw ApiException.notFound("발효 기록");
        return fb;
    }
}
