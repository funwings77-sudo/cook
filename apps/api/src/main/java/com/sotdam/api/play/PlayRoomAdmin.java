package com.sotdam.api.play;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeIndex;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.UserRepository;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 콘솔: 놀이방 요리 사실 검수(초안 → 첫째 확인 → 둘째 확인) · 편성 · 숨기기 · 수치 */
@RestController
@RequestMapping("/api/v1/master/play")
public class PlayRoomAdmin {
    /** 원본이 서로 섞여 있어 놀이에 쓰지 않는 레시피(설계안 6.2절) */
    private static final Set<String> EXCLUDED = Set.of("KR-MFDS-00825");
    private final JdbcTemplate jdbc;
    private final PlayDishes dishes;
    private final PlayRoom room;
    private final UserRepository users;
    private final RecipeIndex index;

    public PlayRoomAdmin(JdbcTemplate jdbc, PlayDishes dishes, PlayRoom room, UserRepository users, RecipeIndex index) { this.jdbc = jdbc; this.dishes = dishes; this.room = room; this.users = users; this.index = index; }

    public record Report(String ingredient, int count) {}
    public record View(long id, String code, String ref, PlayDishes.Facts facts, String status, String note, String reviewer, String secondReviewer, String reviewedAt,
                       String recipeTitle, String recipeSlug, String cover, Integer recipeMinutes, boolean minutesEstimated, List<String> recipeIngredients, List<String> recipeSteps,
                       String sourceName, String license, List<Report> reports, /** 내보내기 전에 고칠 것 */ List<String> problems) {}
    public record Status(String status) {}
    public record Day(String date, String game) {}
    public record Hide(boolean hidden) {}
    public record GameStat(String game, long starts, long finishes, long again, long helps, long shares, long toRecipe, long medianMs, double mistakes, boolean hidden) {}
    public record Variant(String variant, long started, long finished, long won, long openedRecipe) {}
    public record Stats(int days, long people, long cohort, long returned, long cookedIn24h, List<GameStat> games, List<Variant> puzzle, List<Day> schedule) {}

    private record Row(long id, String code, String ref, String payload, String status, String note, Long r1, String reviewer, String second, Timestamp at) {}
    private List<Row> rows(String where, Object... args) {
        return jdbc.query("select id, code, recipe_ref, payload_json, status, note, reviewer_id, reviewer, second_reviewer, reviewed_at from play_contents " + where, (rs, i) -> new Row(rs.getLong(1), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getString(5), rs.getString(6), (Long) rs.getObject(7), rs.getString(8), rs.getString(9), rs.getTimestamp(10)), args);
    }
    private Row own(long id) { return rows("where id = ?", id).stream().findFirst().orElseThrow(() -> ApiException.notFound("요리 사실")); }

    /** 내보내기 규칙: 대표 재료 4개는 레시피에 있고 · 넣지 않는 재료는 같은 이름의 어느 레시피에도 없고 · 둘이 겹치지 않는다 */
    List<String> problems(PlayDishes.Facts f, Recipe r) {
        List<String> o = new ArrayList<>();
        if (r == null) { o.add("레시피가 공개 상태가 아니에요"); return o; }
        if (r.getCoverUrl() == null || r.getCoverUrl().isBlank()) o.add("레시피에 사진이 없어요");
        if (f.name() == null || f.name().isBlank() || f.name().length() > 12) o.add("이름은 1~12자예요");
        if (f.intro() == null || f.intro().isBlank() || f.intro().length() > 40) o.add("한 줄 소개는 1~40자예요");
        if (f.country() == null || f.country().length() != 2 || "ZZ".equals(f.country())) o.add("나라를 정해 주세요");
        if (f.minutes() < 1) o.add("시간을 적어 주세요");
        if (f.timeChecked() && f.minutes() != r.getTotalMinutes()) o.add("확인한 시간이 레시피(" + r.getTotalMinutes() + "분)와 달라요");
        List<String> names = r.getIngredients().stream().map(RecipeDtos.Ingredient::name).toList();
        if (!f.ing().isEmpty() && f.ing().size() != 4) o.add("대표 재료는 4개예요");
        for (String x : f.ing()) if (names.stream().noneMatch(n -> PlayDishes.hit(n, x) || PlayDishes.hit(x, n) || PlayDishes.canon(n).endsWith(PlayDishes.canon(x)))) /* 구운김 → 김 */ o.add("레시피에 없는 대표 재료: " + x);
        if (!f.not().isEmpty() && f.not().size() < 2) o.add("넣지 않는 재료는 2개부터예요");
        for (String x : f.not()) {
            List<String> in = dishes.usedBy(f.name(), x);
            if (!in.isEmpty()) o.add("'" + x + "'을(를) 쓰는 레시피가 있어요: " + String.join(", ", in));
            if (f.ing().stream().anyMatch(y -> PlayDishes.canon(x).equals(PlayDishes.canon(y)))) o.add("대표 재료와 같은 재료: " + x);
        }
        if (f.order() != null && (f.order().size() != 4 || f.order().stream().anyMatch(s -> s.isBlank() || s.length() > 40) || new HashSet<>(f.order()).size() != 4)) o.add("순서는 겹치지 않는 네 문장(40자까지)이에요");
        return o;
    }

    private View view(Row x) {
        Recipe r = dishes.recipe(x.ref()).orElse(null);
        PlayDishes.Facts f = Json.read(x.payload(), PlayDishes.Facts.class);
        List<Report> rep = jdbc.query("select ingredient, count(*) from play_reports where content_id = ? group by ingredient order by 2 desc", (rs, i) -> new Report(rs.getString(1), rs.getInt(2)), x.id());
        return new View(x.id(), x.code(), x.ref(), f, x.status(), x.note(), x.reviewer(), x.second(), x.at() == null ? null : x.at().toInstant().toString(), r == null ? null : r.getTitle(), r == null ? null : r.getSlug(),
                r == null ? null : r.getCoverUrl(), r == null ? null : r.getTotalMinutes(), r != null && r.isMinutesEstimated(), r == null ? List.of() : r.getIngredients().stream().map(RecipeDtos.Ingredient::name).toList(),
                r == null ? List.of() : r.getSteps().stream().map(RecipeDtos.Step::text).toList(), r == null ? null : r.getSourceName(), r == null ? null : r.getSourceLicense(), rep, problems(f, r));
    }

    @GetMapping("/contents")
    @Transactional(readOnly = true)
    public List<View> list() {
        List<String> by = List.of("STALE", "REVIEW", "DRAFT", "LIVE");
        return rows("order by id").stream().sorted(Comparator.comparing((Row x) -> x.note() == null).thenComparing(x -> by.indexOf(x.status()))).map(this::view).toList();
    }

    /** 고치면 다시 초안부터 */
    @PutMapping("/contents/{id}")
    @Transactional
    public View edit(@PathVariable long id, @RequestBody PlayDishes.Facts f) {
        own(id);
        String json = Json.write(f);
        if (json.length() > 4000) throw ApiException.invalid("내용이 너무 길어요");
        jdbc.update("update play_contents set payload_json = ?, status = 'DRAFT', note = null, recipe_hash = null, reviewer_id = null, reviewer = null, second_reviewer_id = null, second_reviewer = null, reviewed_at = null where id = ?", json, id);
        dishes.forget();
        return view(own(id));
    }

    /** APPROVE: 첫째 확인 → REVIEW, 다른 사람이 확인 → LIVE(정답 없는 요리는 한 사람으로 LIVE). DRAFT: 내리기 */
    @PostMapping("/contents/{id}/status")
    @Transactional
    public View status(@PathVariable long id, @RequestBody Status b) {
        Row x = own(id);
        long me = CurrentUser.id();
        String name = users.findById(me).map(u -> u.getDisplayName()).orElse("관리자");
        Timestamp now = Timestamp.from(Instant.now());
        if ("DRAFT".equals(b.status())) jdbc.update("update play_contents set status = 'DRAFT', reviewer_id = null, reviewer = null, second_reviewer_id = null, second_reviewer = null, recipe_hash = null where id = ?", id);
        else if ("APPROVE".equals(b.status())) {
            PlayDishes.Facts f = Json.read(x.payload(), PlayDishes.Facts.class);
            Recipe r = dishes.recipe(x.ref()).orElse(null);
            List<String> bad = problems(f, r);
            if (!bad.isEmpty()) throw ApiException.invalid(bad.get(0));
            if ("REVIEW".equals(x.status())) {
                if (Objects.equals(x.r1(), me)) throw ApiException.conflict("두 번째 확인은 다른 사람이 해야 해요");
                jdbc.update("update play_contents set status = 'LIVE', note = null, second_reviewer_id = ?, second_reviewer = ?, reviewed_at = ?, recipe_hash = ? where id = ?", me, name, now, PlayDishes.hash(r), id);
            } else jdbc.update("update play_contents set status = ?, note = null, reviewer_id = ?, reviewer = ?, second_reviewer_id = null, second_reviewer = null, reviewed_at = ?, recipe_hash = ? where id = ?", f.quiz() ? "REVIEW" : "LIVE", me, name, now, PlayDishes.hash(r), id);
        } else throw ApiException.invalid("상태가 올바르지 않아요");
        dishes.forget();
        return view(own(id));
    }

    /** 후보 뽑기: 사진 · 나라 · 출처가 있는 한국어 레시피에서. 사람이 확인하기 전에는 나가지 않는다 */
    @PostMapping("/contents/candidates")
    @Transactional
    public List<View> candidates(@RequestParam(defaultValue = "10") int size) {
        Set<String> used = new HashSet<>(jdbc.queryForList("select recipe_ref from play_contents", String.class)), names = rows("").stream().map(x -> PlayDishes.canon(Json.read(x.payload(), PlayDishes.Facts.class).name())).collect(Collectors.toCollection(HashSet::new));
        List<RecipeIndex.Row> pool = index.published().stream().filter(r -> !r.untranslated() && !r.adultOnly() && r.hasCover() == 1 && r.sourceKind() != null && r.sourceOriginalId() != null && !EXCLUDED.contains(r.sourceOriginalId())
                && !used.contains(r.sourceOriginalId()) && !"ZZ".equals(r.country()) && r.title().length() <= 8 && r.title().matches("[가-힣 ]+")).collect(Collectors.toCollection(ArrayList::new));
        Map<String, Integer> freq = new HashMap<>();
        index.published().stream().filter(r -> !r.untranslated()).forEach(r -> Arrays.stream(r.ingredientNames().split("[|]")).filter(x -> !x.isBlank()).map(PlayDishes::canon).distinct().forEach(x -> freq.merge(x, 1, Integer::sum)));
        List<String> common = freq.entrySet().stream().filter(e -> e.getKey().matches("[가-힣]{2,5}")).sorted(Map.Entry.<String, Integer>comparingByValue().reversed()).limit(60).map(Map.Entry::getKey).toList();
        Collections.shuffle(pool);
        pool.sort(Comparator.comparingInt(r -> -Math.min(5, r.cookCount())));
        List<View> out = new ArrayList<>();
        for (RecipeIndex.Row x : pool) {
            if (out.size() >= Math.max(1, Math.min(30, size))) break;
            if (!names.add(PlayDishes.canon(x.title()))) continue;
            Recipe r = dishes.recipe(x.sourceOriginalId()).orElse(null);
            if (r == null) continue;
            // 흔한 양념보다 그 요리를 알아볼 수 있는 재료부터
            List<String> ing = r.getIngredients().stream().map(i -> i.name().replaceAll("\\([^)]*\\)?", "").strip()).filter(n -> n.matches("[가-힣 ]{1,8}")).distinct()
                    .sorted(Comparator.comparingInt(n -> freq.getOrDefault(PlayDishes.canon(n), 1) > index.published().size() / 8 ? 1 : 0)).limit(4).toList();
            if (ing.size() < 4) continue;
            List<String> mixed = new ArrayList<>(common);
            Collections.shuffle(mixed);
            List<String> not = new ArrayList<>();
            for (String c : mixed) { if (not.size() == 4) break; if (ing.stream().noneMatch(i -> PlayDishes.hit(i, c) || PlayDishes.hit(c, i)) && dishes.usedBy(x.title(), c).isEmpty()) not.add(c); }
            String intro = r.getSummary() == null ? "" : r.getSummary().length() > 40 ? r.getSummary().substring(0, 40) : r.getSummary();
            PlayDishes.Facts f = new PlayDishes.Facts(x.title(), x.country(), r.getTotalMinutes(), intro, ing, not, null, null, null, List.of(50, 50), false);
            jdbc.update("insert into play_contents(code, recipe_ref, payload_json, status, created_at) values (?, ?, ?, 'DRAFT', ?)", "r" + r.getId(), x.sourceOriginalId(), Json.write(f), Timestamp.from(Instant.now()));
            out.add(view(rows("where code = ?", "r" + r.getId()).get(0)));
        }
        return out;
    }

    @PutMapping("/schedule")
    @Transactional
    public List<Day> schedule(@RequestBody Day b) {
        LocalDate d = PuzzleService.parse(b.date());
        if (d.isBefore(Months.today())) throw ApiException.invalid("지난 날은 바꿀 수 없어요");
        jdbc.update("delete from play_schedule where play_date = ?", d);
        if (b.game() != null && !b.game().isBlank()) jdbc.update("insert into play_schedule(play_date, game) values (?, ?)", d, PlayRoom.game(b.game()));
        return upcoming();
    }
    private List<Day> upcoming() { return jdbc.query("select play_date, game from play_schedule where play_date >= ? order by play_date", (rs, i) -> new Day(rs.getObject(1, LocalDate.class).toString(), rs.getString(2)), Months.today()); }

    /** 사랑받지 못하는 놀이를 목록에서 숨긴다(설계안 8.3절) */
    @PutMapping("/games/{game}")
    @Transactional
    public ResponseEntity<Void> hide(@PathVariable String game, @RequestBody Hide b) {
        String k = "HIDE:" + PlayRoom.game(game);
        if (jdbc.update("update play_switches set enabled = ? where name = ?", b.hidden(), k) == 0) jdbc.update("insert into play_switches(name, enabled) values (?, ?)", k, b.hidden());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/stats")
    @Transactional(readOnly = true)
    public Stats stats(@RequestParam(defaultValue = "14") int days) {
        int span = Math.max(1, Math.min(90, days));
        LocalDate today = Months.today(), from = today.minusDays(span - 1L);
        Timestamp at = Timestamp.from(Months.startOfDay(from));
        Map<String, Map<String, Long>> ev = new HashMap<>();
        jdbc.query("select game, event, sum(n) from play_counts where play_date >= ? group by game, event", rs -> { ev.computeIfAbsent(rs.getString(1), k -> new HashMap<>()).put(rs.getString(2), rs.getLong(3)); }, from);
        Map<String, List<Integer>> ms = new HashMap<>();
        Map<String, Integer> miss = new HashMap<>();
        Map<String, Long> open = new HashMap<>();
        jdbc.query("select game, play_ms, mistakes, to_recipe from play_results where finished_at >= ?", rs -> {
            ms.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(rs.getInt(2));
            miss.merge(rs.getString(1), rs.getInt(3), Integer::sum);
            if (rs.getBoolean(4)) open.merge(rs.getString(1), 1L, Long::sum);
        }, at);
        List<String> hidden = room.hidden();
        List<GameStat> games = PlayRoom.GAMES.stream().map(g -> {
            List<Integer> t = ms.getOrDefault(g, List.of()).stream().sorted().toList();
            Map<String, Long> e = ev.getOrDefault(g, Map.of());
            return new GameStat(g, e.getOrDefault("start", 0L), t.size(), e.getOrDefault("again", 0L), e.getOrDefault("help", 0L), e.getOrDefault("share", 0L), open.getOrDefault(g, 0L),
                    t.isEmpty() ? 0 : t.get(t.size() / 2), t.isEmpty() ? 0 : Math.round(miss.get(g) * 10.0 / t.size()) / 10.0, hidden.contains(g));
        }).toList();
        Map<String, TreeSet<LocalDate>> who = new HashMap<>();
        jdbc.query("select user_id, guest_key, finished_at from play_results", rs -> { who.computeIfAbsent(rs.getObject(1) != null ? "u" + rs.getLong(1) : "g" + rs.getString(2), k -> new TreeSet<>()).add(rs.getTimestamp(3).toInstant().atZone(Months.KST).toLocalDate()); });
        var cohort = who.values().stream().filter(d -> !d.first().isAfter(today.minusDays(7))).toList();
        // 놀이에서 만난 요리를 24시간 안에 실제로 만들고 기록한 판
        Long cooked = jdbc.queryForObject("select count(*) from play_results p where p.finished_at >= ? and exists (select 1 from cook_logs c where c.user_id = p.user_id and c.recipe_id = p.recipe_id and c.cooked_at >= p.finished_at and c.cooked_at <= p.finished_at + interval '1' day)", Long.class, at);
        List<Variant> v = jdbc.query("select variant, count(*), sum(case when state <> 'PLAYING' then 1 else 0 end), sum(case when state = 'WON' then 1 else 0 end), sum(case when opened_recipe then 1 else 0 end) from puzzle_plays where late = false and play_date >= ? group by variant order by variant",
                (rs, i) -> new Variant(rs.getString(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5)), from);
        return new Stats(span, who.values().stream().filter(d -> !d.last().isBefore(from)).count(), cohort.size(), cohort.stream().filter(d -> !d.last().isBefore(d.first().plusDays(7))).count(), cooked == null ? 0 : cooked, games, v, upcoming());
    }
}
