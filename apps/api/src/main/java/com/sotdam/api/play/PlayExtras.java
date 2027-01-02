package com.sotdam.api.play;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.community.CommunityRepos;
import com.sotdam.api.community.CommunityService;
import com.sotdam.api.community.CookReviewService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.UserRepository;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 문제 아래 한 줄 대화 · 완성 사진 · 이번 주 한 솥 모임 · 뒤죽박죽 조리법 */
@Service
public class PlayExtras {
    public static final int TALK_MAX = 200;
    private final JdbcTemplate jdbc;
    private final PuzzleService puzzles;
    private final PuzzleRepos.Puzzles repo;
    private final CommunityService community;
    private final CookReviewService reviews;
    private final CommunityRepos.PublicCooks cooks;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;

    public PlayExtras(JdbcTemplate jdbc, PuzzleService puzzles, PuzzleRepos.Puzzles repo, CommunityService community, CookReviewService reviews, CommunityRepos.PublicCooks cooks,
                      RecipeRepository recipes, RecipeMapper mapper, UserRepository users) {
        this.jdbc = jdbc;
        this.puzzles = puzzles;
        this.repo = repo;
        this.community = community;
        this.reviews = reviews;
        this.cooks = cooks;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
    }

    // ───────── 한 줄 대화 ─────────

    public record Talk(Long threadId, int count, List<CommunityService.AnswerView> items) {}

    private Long threadOf(LocalDate d) {
        return jdbc.queryForList("select thread_id from puzzle_talks where play_date = ?", Long.class, d).stream().findFirst().orElse(null);
    }

    /** 정답 이야기가 나오므로 끝까지 푼 사람에게만 글을 보여 준다 */
    @Transactional(readOnly = true)
    public Talk talk(Long uid, String guest, String date) {
        LocalDate d = PuzzleService.parse(date);
        if (!puzzles.finished(uid, guest, d)) throw ApiException.forbidden("문제를 끝까지 풀면 볼 수 있어요");
        Long id = threadOf(d);
        if (id == null) return new Talk(null, 0, List.of());
        try {
            List<CommunityService.AnswerView> all = community.detail(id, uid).answers().stream().sorted(Comparator.comparing(CommunityService.AnswerView::createdAt).reversed()).toList();
            return new Talk(id, all.size(), all.stream().limit(20).toList());
        } catch (ApiException hidden) { return new Talk(null, 0, List.of()); }
    }

    @Transactional
    public synchronized Talk say(long uid, String date, String body) {
        LocalDate d = PuzzleService.parse(date);
        if (!puzzles.finished(uid, null, d)) throw ApiException.forbidden("문제를 끝까지 풀면 쓸 수 있어요");
        String b = body == null ? "" : body.strip().replaceAll("\\s+", " ");
        if (b.isEmpty() || b.length() > TALK_MAX) throw ApiException.invalid("한 줄은 1~" + TALK_MAX + "자예요");
        Long id = threadOf(d);
        if (id == null) {
            Long host = jdbc.queryForList("select id from users where roles like '%SUPER_MASTER%' order by id", Long.class).stream().findFirst().orElseThrow(() -> ApiException.notFound("운영 계정"));
            id = community.ask(host, "GENERAL", "오늘의 한 솥 이야기 · " + d.getMonthValue() + "월 " + d.getDayOfMonth() + "일", "문제를 푼 사람들이 나눈 한 줄이에요. 정답이 나올 수 있어요.", null, null, false).id();
            jdbc.update("insert into puzzle_talks(play_date, thread_id) values (?, ?)", d, id);
        }
        community.say(uid, id, b);
        return talk(uid, null, date);
    }

    // ───────── 완성 사진 ─────────

    public record Photo(CookReviewService.PublicCook cook, long recipeId, String recipeSlug, String recipeTitle, String country) {}

    /** 모두에게 보이기로 한 완성 사진을 새것부터. 잘한 순서로 세우지 않는다 */
    @Transactional(readOnly = true)
    public List<Photo> photos(Long uid, Long recipeId, Instant since, int size) {
        List<Long> ids = jdbc.queryForList("select c.id from cook_logs c join recipes r on r.id = c.recipe_id where c.public_review = true and c.hidden = false and c.photo_file_id is not null "
                + "and r.status = 'PUBLISHED' and r.adult_only = false and (cast(? as bigint) is null or r.id = ?) and c.cooked_at >= ? order by c.cooked_at desc, c.id desc limit ?",
                Long.class, recipeId, recipeId, java.sql.Timestamp.from(since == null ? Instant.EPOCH : since), Math.max(1, Math.min(30, size)));
        List<Photo> out = new ArrayList<>();
        for (Long id : ids) cooks.findById(id).ifPresent(c -> recipes.findById(c.getRecipeId()).ifPresent(r -> {
            var v = reviews.view(c, r.getCategory(), uid);
            if (v.photoUrl() != null) out.add(new Photo(v, r.getId(), r.getSlug(), r.getTitle(), r.getCountry()));
        }));
        return out;
    }

    // ───────── 이번 주 한 솥 모임 ─────────

    public record Week(String from, String to, String name, String country, String story, RecipeDtos.RecipeCard recipe, List<Photo> photos) {}

    /** 지난주 정답 가운데 레시피를 가장 많이 연 요리. 지난주 문제가 없으면 이번 주에 이미 지나간 정답 */
    @Transactional
    public synchronized Week week(Long uid, String lang) {
        if (!puzzles.on("WEEK")) return null;
        LocalDate today = PuzzleService.today(), mon = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Long pid = jdbc.queryForList("select puzzle_id from play_weeks where week_start = ?", Long.class, mon).stream().findFirst().orElse(null);
        if (pid == null) {
            for (LocalDate[] w : new LocalDate[][]{{mon.minusDays(7), mon}, {mon, today}}) {
                pid = jdbc.queryForList("select d.puzzle_id from puzzle_days d left join puzzle_plays p on p.play_date = d.play_date and p.opened_recipe = true "
                        + "where d.play_date >= ? and d.play_date < ? group by d.puzzle_id, d.play_date order by count(p.id) desc, d.play_date", Long.class, w[0], w[1])
                        .stream().filter(x -> repo.findById(x).flatMap(puzzles::recipe).isPresent()).findFirst().orElse(null);
                if (pid != null) break;
            }
            if (pid == null) return null;
            jdbc.update("insert into play_weeks(week_start, puzzle_id) values (?, ?)", mon, pid);
        }
        Puzzle z = repo.findById(pid).orElse(null);
        Recipe r = z == null ? null : puzzles.recipe(z).orElse(null);
        if (r == null) return null;
        var a = puzzles.answer(z, lang);
        return new Week(mon.toString(), mon.plusDays(6).toString(), a.name(), a.country(), a.story(), mapper.card(r, null),
                photos(uid, r.getId(), mon.atStartOfDay(PuzzleService.KST).toInstant(), 30));
    }

    // ───────── 뒤죽박죽 조리법 ─────────

    public static final int MIN_STEPS = 4, MAX_STEPS = 6;
    public record Scramble(long id, String title, String country, List<String> steps) {}
    public record Checked(List<Boolean> right, boolean done, RecipeDtos.RecipeCard recipe) {}
    public record ScrambleAdmin(long id, String title, String slug, List<String> steps, List<String> recipeSteps, String status, String reviewer) {}
    private record Row(long id, long recipeId, List<String> steps, String status, String reviewer) {}

    private List<Row> rows(String where, Object... args) {
        return jdbc.query("select id, recipe_id, steps_json, status, reviewer from scrambles " + where + " order by id", (rs, i) -> {
            List<String> s = new ArrayList<>();
            Json.MAPPER.readTree(rs.getString(3)).forEach(x -> s.add(x.asText()));
            return new Row(rs.getLong(1), rs.getLong(2), s, rs.getString(4), rs.getString(5));
        }, args);
    }

    private Optional<Recipe> open(Row w) { return recipes.findById(w.recipeId()).filter(r -> "PUBLISHED".equals(r.getStatus()) && !r.isAdultOnly()); }

    /** 모두에게 같은 섞임. 처음부터 맞는 순서로 나오지 않게 한다 */
    static List<Integer> order(long id, int n) {
        List<Integer> o = new ArrayList<>();
        for (int i = 0; i < n; i++) o.add(i);
        List<Integer> sorted = List.copyOf(o);
        for (long k = 0; o.equals(sorted); k++) Collections.shuffle(o, new Random(id * 131 + k));
        return o;
    }

    @Transactional(readOnly = true)
    public Scramble scramble() {
        if (!puzzles.on("SCRAMBLE")) return null;
        List<Row> ok = rows("where status = 'APPROVED'").stream().filter(w -> open(w).isPresent()).toList();
        if (ok.isEmpty()) return null;
        Row w = ok.get((int) Math.floorMod(PuzzleService.today().toEpochDay(), (long) ok.size()));
        Recipe r = open(w).orElseThrow();
        return new Scramble(w.id(), r.getTitle(), r.getCountry(), order(w.id(), w.steps().size()).stream().map(w.steps()::get).toList());
    }

    /** order = 화면에 받은 단계 번호를 놓은 차례 */
    @Transactional(readOnly = true)
    public Checked check(long id, List<Integer> order) {
        Row w = rows("where id = ? and status = 'APPROVED'", id).stream().findFirst().filter(x -> puzzles.on("SCRAMBLE")).orElseThrow(() -> ApiException.notFound("문제"));
        int n = w.steps().size();
        if (order == null || order.size() != n || order.contains(null) || new HashSet<>(order).size() != n || order.stream().anyMatch(i -> i < 0 || i >= n)) throw ApiException.invalid("단계를 모두 놓아 주세요");
        List<Integer> mixed = order(id, n);
        List<Boolean> right = new ArrayList<>();
        for (int i = 0; i < n; i++) right.add(mixed.get(order.get(i)) == i);
        boolean done = !right.contains(false);
        return new Checked(right, done, done ? open(w).map(r -> mapper.card(r, null)).orElse(null) : null);
    }

    @Transactional(readOnly = true)
    public List<ScrambleAdmin> scrambles() {
        return rows("").stream().map(w -> {
            Recipe r = recipes.findById(w.recipeId()).orElse(null);
            return new ScrambleAdmin(w.id(), r == null ? "지운 레시피" : r.getTitle(), r == null ? null : r.getSlug(), w.steps(), r == null ? List.of() : r.getSteps().stream().map(RecipeDtos.Step::text).toList(), w.status(), w.reviewer());
        }).toList();
    }

    /** 한 솥 정답 요리에서 후보를 만든다. 레시피 문장을 그대로 쓰고, 확인 전에는 나가지 않는다 */
    @Transactional
    public int scrambleCandidates() {
        Set<Long> have = new HashSet<>(jdbc.queryForList("select recipe_id from scrambles", Long.class));
        int n = 0;
        for (Puzzle z : repo.findByStatusOrderByIdAsc("APPROVED")) {
            Recipe r = puzzles.recipe(z).orElse(null);
            if (r == null || r.getTextLanguage() != null || !have.add(r.getId())) continue;
            List<String> s = r.getSteps().stream().map(x -> x.text() == null ? "" : x.text().strip()).filter(x -> x.length() >= 6 && x.length() <= 160).distinct().toList();
            if (s.size() < MIN_STEPS) continue;
            List<String> pick = new ArrayList<>();
            int take = Math.min(5, s.size());
            for (int i = 0; i < take; i++) pick.add(s.get(Math.round(i * (s.size() - 1) / (float) (take - 1))));
            jdbc.update("insert into scrambles(recipe_id, steps_json, status, created_at) values (?, ?, 'DRAFT', ?)", r.getId(), Json.write(pick), java.sql.Timestamp.from(Instant.now()));
            n++;
        }
        return n;
    }

    @Transactional
    public void saveScramble(long id, List<String> steps, String status) {
        Row w = rows("where id = ?", id).stream().findFirst().orElseThrow(() -> ApiException.notFound("문제"));
        List<String> s = steps == null ? w.steps() : steps.stream().map(String::strip).filter(x -> !x.isEmpty()).toList();
        if (s.size() < MIN_STEPS || s.size() > MAX_STEPS || new HashSet<>(s).size() != s.size() || s.stream().anyMatch(x -> x.length() > 300)) throw ApiException.invalid("단계는 겹치지 않게 4~6개가 필요해요(300자까지)");
        String st = status == null ? "DRAFT" : status;
        if (!List.of("DRAFT", "APPROVED", "HIDDEN").contains(st)) throw ApiException.invalid("상태가 올바르지 않아요");
        String who = "APPROVED".equals(st) ? users.findById(CurrentUser.id()).map(u -> u.getDisplayName()).orElse("관리자") : null;
        jdbc.update("update scrambles set steps_json = ?, status = ?, reviewer = ? where id = ?", Json.write(s), st, who, id);
    }
}
