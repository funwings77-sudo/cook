package com.sotdam.api.brew;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.community.PublicUsers;
import com.sotdam.api.ferment.BatchController;
import com.sotdam.api.ferment.BatchStats;
import com.sotdam.api.ferment.FermentBatch;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * v4 B5 양조 레시피 라이브러리: 배치 → 공개 레시피로 공유, 검색·정렬(인기·새로운), 좋아요, 내 새 배치로 복사(일정 복사, 작성자에게
 * BREW_RECIPE_CLONED 알림 — 자기 레시피 복사는 알리지 않음), 내 공유 목록·삭제. 술 종류는 성인 인증 사용자만 보고·공유하고·복사한다.
 */
@RestController
@RequestMapping("/api/v1")
public class BrewRecipeController {
    static final int PAGE_SIZE = 20;

    public record BrewRecipeView(long id, String name, String kind, String style, PublicUsers.PublicUser author, String summary, Double volumeL,
                                 Double og, Double fg, Double abv, List<BrewRecipe.Ingredient> ingredients, List<BrewRecipe.TimelineStep> timeline,
                                 int likes, boolean likedByMe, int clones, String createdAt, Long fromBatchId) {}
    public record ShareBody(String name, String summary, Double volumeL, String style) {}
    public record CloneBody(String name, String startedAt) {}

    private final BrewRecipe.Repo repo;
    private final BrewRecipe.Like.Repo likes;
    private final BatchController.Repo batches;
    private final RecipeRepository recipes;
    private final PublicUsers publicUsers;
    private final NotificationService notifications;
    private final EntitlementService entitlements;
    private final Viewers viewers;

    public BrewRecipeController(BrewRecipe.Repo repo, BrewRecipe.Like.Repo likes, BatchController.Repo batches, RecipeRepository recipes,
                                PublicUsers publicUsers, NotificationService notifications, EntitlementService entitlements, Viewers viewers) {
        this.repo = repo;
        this.likes = likes;
        this.batches = batches;
        this.recipes = recipes;
        this.publicUsers = publicUsers;
        this.notifications = notifications;
        this.entitlements = entitlements;
        this.viewers = viewers;
    }

    BrewRecipeView view(BrewRecipe b, Long viewer) {
        boolean liked = viewer != null && likes.existsByBrewRecipeIdAndUserId(b.getId(), viewer);
        return new BrewRecipeView(b.getId(), b.getName(), b.getKind(), b.getStyle(), publicUsers.of(b.getAuthorId(), "FERMENTATION"), b.getSummary(),
                b.getVolumeL(), b.getOg(), b.getFg(), b.getAbv(), b.ingredients(), b.timeline(), b.getLikes(), liked, b.getClones(),
                b.getCreatedAt().toString(), b.getFromBatchId());
    }

    // ───────── 공유 ─────────

    @PostMapping("/me/batches/{id}/share")
    @Transactional
    public BrewRecipeView share(@PathVariable long id, @RequestBody ShareBody in) {
        long uid = CurrentUser.id();
        FermentBatch fb = batches.findById(id).filter(b -> b.getUserId().equals(uid)).orElseThrow(() -> ApiException.notFound("발효 기록"));
        Recipe recipe = fb.getRecipeId() == null ? null : recipes.findById(fb.getRecipeId()).orElse(null);
        boolean alcoholic = BrewBatches.alcoholicKind(fb.getKind()) || (recipe != null && recipe.isAdultOnly());
        if (alcoholic) viewers.requireAdult(uid);
        if (in == null || in.name() == null || in.name().isBlank() || in.name().trim().length() > 80) throw ApiException.invalid("레시피 이름을 1~80자로 적어 주세요");
        if (in.summary() == null || in.summary().isBlank() || in.summary().length() > 1000) throw ApiException.invalid("소개를 1~1000자로 적어 주세요");
        if (in.volumeL() != null && (in.volumeL().isNaN() || in.volumeL() < 0.1 || in.volumeL() > 1000)) throw ApiException.invalid("양은 0.1~1000L 사이예요");
        String style = in.style() == null || in.style().isBlank() ? fb.getStyle() : in.style().trim();
        if (style != null && FermentStyles.find(style).isEmpty()) throw ApiException.invalid("알 수 없는 스타일이에요: " + style);

        BrewRecipe b = new BrewRecipe();
        b.setAuthorId(uid);
        b.setName(in.name().trim());
        b.setKind(fb.getKind() == null ? "OTHER" : fb.getKind());
        b.setStyle(style);
        b.setSummary(in.summary().trim());
        b.setVolumeL(in.volumeL());
        Double og = BrewBatches.firstGravity(fb);
        Double last = BrewBatches.lastGravity(fb);
        Double fg = last != null && og != null && !last.equals(og) ? last : fb.getTargetFg();
        b.setOg(og);
        b.setFg(fg);
        b.setAbv(og != null && fg != null && og >= fg ? BatchStats.abv(og, fg) : null);
        b.setAlcoholic(alcoholic);
        b.setFromBatchId(fb.getId());
        List<BrewRecipe.Ingredient> ings = new ArrayList<>();
        if (recipe != null) for (RecipeDtos.Ingredient i : recipe.getIngredients())
            ings.add(new BrewRecipe.Ingredient(i.name(), i.grams(), i.household() == null || i.household().isBlank() ? null : i.household()));
        b.ingredients(ings);
        List<BrewRecipe.TimelineStep> steps = new ArrayList<>();
        for (FermentBatch.TimelineItem t : fb.timeline()) {
            double days = Duration.between(fb.getStartedAt(), Instant.parse(t.at())).toMinutes() / 1440.0;
            steps.add(new BrewRecipe.TimelineStep(Math.max(0, Math.round(days * 10) / 10.0), t.text()));
        }
        b.timeline(steps);
        return view(repo.save(b), uid);
    }

    // ───────── 공개 목록·상세 ─────────

    @GetMapping("/brew-recipes")
    @Transactional(readOnly = true)
    public TastingController.PageView<BrewRecipeView> list(@RequestParam(required = false) String kind, @RequestParam(required = false) String q,
                                                           @RequestParam(required = false) String sort, @RequestParam(defaultValue = "0") int page) {
        Long viewer = CurrentUser.idOptional().orElse(null);
        boolean adult = viewers.adult(viewer);
        if (kind != null && !kind.isBlank() && !BatchStats.KINDS.contains(kind)) throw ApiException.invalid("알 수 없는 배치 종류예요: " + kind);
        if (sort != null && !sort.isBlank() && !List.of("POPULAR", "NEW").contains(sort)) throw ApiException.invalid("정렬은 POPULAR 또는 NEW예요");
        String k = q == null ? "" : q.replace(" ", "").toLowerCase(Locale.ROOT);
        Comparator<BrewRecipe> newest = Comparator.comparing(BrewRecipe::getCreatedAt).reversed().thenComparing(BrewRecipe::getId, Comparator.reverseOrder());
        Comparator<BrewRecipe> order = "NEW".equals(sort) ? newest
                : Comparator.comparingInt((BrewRecipe b) -> b.getLikes() * 2 + b.getClones() * 3).reversed().thenComparing(newest);
        List<BrewRecipe> all = repo.findByHiddenFalse().stream()
                .filter(b -> adult || !b.isAlcoholic())
                .filter(b -> kind == null || kind.isBlank() || kind.equals(b.getKind()))
                .filter(b -> k.isEmpty() || text(b).contains(k))
                .sorted(order).toList();
        int p = Math.max(0, page);
        List<BrewRecipeView> items = all.stream().skip((long) p * PAGE_SIZE).limit(PAGE_SIZE).map(b -> view(b, viewer)).toList();
        return new TastingController.PageView<>(items, p, PAGE_SIZE, all.size());
    }

    private static String text(BrewRecipe b) {
        return (b.getName() + "|" + b.getSummary() + "|" + (b.getStyle() == null ? "" : b.getStyle() + "|"
                + FermentStyles.find(b.getStyle()).map(FermentStyles.Style::name).orElse(""))).replace(" ", "").toLowerCase(Locale.ROOT);
    }

    @GetMapping("/brew-recipes/{id}")
    @Transactional(readOnly = true)
    public BrewRecipeView get(@PathVariable long id) {
        Long viewer = CurrentUser.idOptional().orElse(null);
        return view(visible(id, viewer), viewer);
    }

    private BrewRecipe visible(long id, Long viewer) {
        BrewRecipe b = repo.findById(id).filter(x -> !x.isHidden()).orElseThrow(() -> ApiException.notFound("양조 레시피"));
        if (b.isAlcoholic() && !viewers.adult(viewer)) throw ApiException.adultRequired();
        return b;
    }

    @PostMapping("/brew-recipes/{id}/like")
    @Transactional
    public ResponseEntity<Void> like(@PathVariable long id) {
        long uid = CurrentUser.id();
        BrewRecipe b = visible(id, uid);
        if (!likes.existsByBrewRecipeIdAndUserId(id, uid)) {
            BrewRecipe.Like l = new BrewRecipe.Like();
            l.setBrewRecipeId(id);
            l.setUserId(uid);
            likes.saveAndFlush(l);
            b.setLikes((int) likes.countByBrewRecipeId(id));
        }
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/brew-recipes/{id}/like")
    @Transactional
    public ResponseEntity<Void> unlike(@PathVariable long id) {
        long uid = CurrentUser.id();
        BrewRecipe b = repo.findById(id).orElseThrow(() -> ApiException.notFound("양조 레시피"));
        likes.findByBrewRecipeIdAndUserId(id, uid).ifPresent(l -> {
            likes.delete(l);
            likes.flush();
            b.setLikes((int) likes.countByBrewRecipeId(id));
        });
        return ResponseEntity.noContent().build();
    }

    /** 내 새 배치로 복사: 이름·종류·OG·목표 FG(=레시피 FG)·스타일·일정(startedAt 기준으로 다시 계산) */
    @PostMapping("/brew-recipes/{id}/clone")
    @Transactional
    public BatchController.BatchView cloneRecipe(@PathVariable long id, @RequestBody(required = false) CloneBody in) {
        long uid = CurrentUser.id();
        BrewRecipe b = visible(id, uid);
        if (b.isAlcoholic()) viewers.requireAdult(uid);
        int limit = entitlements.limits(uid).activeBatches();
        if (batches.countByUserIdAndStatus(uid, "ACTIVE") >= limit) throw ApiException.limit("무료로는 발효 기록을 " + limit + "개까지 동시에 할 수 있어요");
        String name = in == null || in.name() == null || in.name().isBlank() ? b.getName() : in.name().trim();
        if (name.length() > 120) throw ApiException.invalid("병 이름은 120자까지예요");
        Instant start;
        try { start = in == null || in.startedAt() == null || in.startedAt().isBlank() ? Instant.now() : Instant.parse(in.startedAt()); }
        catch (Exception e) { throw ApiException.invalid("시작 시각 형식이 올바르지 않아요(ISO-8601)"); }

        FermentBatch fb = new FermentBatch();
        fb.setUserId(uid);
        fb.setName(name);
        fb.setStartedAt(start);
        fb.setStatus("ACTIVE");
        fb.setKind(b.getKind());
        fb.setOg(b.getOg());
        fb.setTargetFg(b.getFg());
        fb.setStyle(b.getStyle());
        if ("SOURDOUGH_STARTER".equals(b.getKind())) { fb.setFeedEveryHours(24); fb.setNextFeedAt(start.plus(Duration.ofHours(24))); }
        List<FermentBatch.TimelineItem> t = new ArrayList<>();
        for (BrewRecipe.TimelineStep s : b.timeline())
            t.add(new FermentBatch.TimelineItem(start.plus(Duration.ofMinutes(Math.round(s.afterDays() * 1440))).toString(), s.text(), false, null));
        fb.timeline(t);
        batches.save(fb);

        b.setClones(b.getClones() + 1);
        if (!b.getAuthorId().equals(uid))
            notifications.notify(b.getAuthorId(), "BREW_RECIPE_CLONED", "내 양조 레시피를 누가 따라 빚어요", null,
                    "'{name}' 레시피가 새 배치로 복사됐어요(지금까지 {count}번)", NotificationService.p("name", b.getName(), "count", b.getClones()), "/brew-recipes/" + b.getId());
        return BatchController.view(fb);
    }

    // ───────── 내 공유 ─────────

    @GetMapping("/me/brew-recipes")
    @Transactional(readOnly = true)
    public List<BrewRecipeView> mine() {
        long uid = CurrentUser.id();
        return repo.findByAuthorIdOrderByCreatedAtDesc(uid).stream().filter(b -> !b.isHidden()).map(b -> view(b, uid)).toList();
    }

    @DeleteMapping("/me/brew-recipes/{id}")
    @Transactional
    public ResponseEntity<Void> delete(@PathVariable long id) {
        long uid = CurrentUser.id();
        BrewRecipe b = repo.findById(id).filter(x -> x.getAuthorId().equals(uid)).orElseThrow(() -> ApiException.notFound("양조 레시피"));
        likes.deleteByBrewRecipeId(id);
        repo.delete(b);
        return ResponseEntity.noContent().build();
    }
}
