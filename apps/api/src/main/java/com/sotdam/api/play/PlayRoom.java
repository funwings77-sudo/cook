package com.sotdam.api.play;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.discovery.SeasonalService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.user.UserRepository;
import java.sql.Timestamp;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 놀이방: 요리 사실 내려 주기 · 끝낸 판 저장 · 이번 주 상차림 · 요리 도감 · 신고.
 * 판정은 화면에서 한다(등수 · 상품이 없다). 상차림은 저장하지 않고 기록에서 한국 시간 날짜로 계산한다.
 */
@Service
public class PlayRoom {
    /** 놀이 이름(packages/shared/src/games/index.ts 의 GAMES 와 같다 — PlayRoomTest 가 견준다) */
    public static final List<String> GAMES = List.of("world", "quest", "cross", "story", "boss", "cup", "type", "fortune", "ladder", "updown", "rps", "longer",
            "stack", "heat", "cut", "jeon", "catch", "whack", "toast", "run", "pour", "skewer", "pop", "match3", "sort", "merge", "fridge", "g2048", "flood",
            "swap", "slide", "sudoku", "mine", "lights", "hanoi", "shop", "ttt", "bingo", "odd", "spot", "count", "cups", "numbers", "serve", "pair",
            "chosung", "zoom", "shadow", "three", "ox", "spell", "search", "put", "order");
    static final List<String> EVENTS = List.of("open", "start", "help", "again", "to_recipe", "share");
    private static final Pattern PLAY_ID = Pattern.compile("^[A-Za-z0-9-]{8,64}$");
    static final int REPORT_LIMIT = 10;

    private final JdbcTemplate jdbc;
    private final PlayDishes dishes;
    private final PuzzleService puzzles;
    private final UserRepository users;
    private final SeasonalService seasonal;

    public PlayRoom(JdbcTemplate jdbc, PlayDishes dishes, PuzzleService puzzles, UserRepository users, SeasonalService seasonal) {
        this.jdbc = jdbc; this.dishes = dishes; this.puzzles = puzzles; this.users = users; this.seasonal = seasonal;
    }

    public record Dish(String code, String name, String country, int minutes, String intro, List<String> ing, List<String> not, List<String> order, String hero,
                       String kind, List<Integer> focus, boolean timeChecked, int weight, String photo, long recipeId, String slug, Source source, Credit photoCredit) {}
    public record Source(String name, String license, String url) {}
    public record Credit(String author, String license, String url) {}
    /** filled = 그날 놀이에 나온 요리를 그날 실제로 만들고 기록함 */
    public record Bowl(String date, boolean played, boolean filled) {}
    public record Tray(String from, String to, List<Bowl> days, int count) {}
    public record Today(String date, String game, List<String> hidden, Tray tray, boolean puzzleDone) {}
    public record Met(String code, String name, String country, String photo, String slug, String metOn, boolean cooked) {}
    public record Record(List<Tray> weeks, List<Met> dishes, int total) {}
    public record Done(String guest, String id, Long ms, Integer mistakes, Integer helps, Double score, Boolean slow, String dish, String finishedAt) {}
    public record Saved(boolean first, Tray tray) {}

    /** 누구 기록인가: 회원이면 계정, 아니면 기기 열쇠 */
    private record Who(String col, Object key) {}
    private static Who who(Long uid, String guest) {
        if (uid != null) return new Who("user_id", uid);
        String g = PuzzleService.guest(guest);
        return g == null ? null : new Who("guest_key", g);
    }

    @Transactional
    public Today today(Long uid, String guest) {
        if (uid != null && guest != null) merge(uid, guest);
        LocalDate d = Months.today();
        Who w = who(uid, guest);
        String set = jdbc.queryForList("select game from play_schedule where play_date = ?", String.class, d).stream().findFirst().orElse(null);
        return new Today(d.toString(), set, hidden(), tray(w, d), w != null && puzzles.finished(uid, guest, d));
    }

    List<String> hidden() {
        return jdbc.queryForList("select name from play_switches where name like 'HIDE:%' and enabled = true order by name", String.class).stream().map(x -> x.substring(5)).toList();
    }

    // ───────── 요리 ─────────

    /** 이 사람에게 낼 수 있는 요리. 알레르기 · 못 먹는 재료가 든 요리는 여기서 뺀다 */
    @Transactional
    public List<Dish> dishes(Long uid, String guest) {
        List<String> avoid = uid == null ? List.of() : users.findById(uid).map(u -> u.getAvoidIngredients()).orElse(List.of()).stream().map(String::strip).filter(x -> !x.isEmpty()).toList();
        Set<String> season = seasonal.seasonalIngredients(Months.today().getMonthValue()).stream().map(i -> "|" + i.slug() + "|").collect(Collectors.toSet());
        Who w = who(uid, guest);
        Set<String> recent = w == null ? Set.of() : new HashSet<>(jdbc.queryForList("select distinct dish from play_results where " + w.col() + " = ? and finished_at >= ?", String.class, w.key(), Timestamp.from(Instant.now().minus(Duration.ofDays(14)))));
        List<PlayDishes.Live> live = dishes.live();
        int popular = live.stream().map(x -> x.recipe().getCookCount()).filter(n -> n > 0).sorted(Comparator.reverseOrder()).skip(live.size() / 4).findFirst().orElse(1);
        return live.stream().filter(x -> avoid.stream().noneMatch(a -> x.recipe().getIngredients().stream().anyMatch(i -> PlayDishes.hit(i.name(), a)) || x.facts().ing().stream().anyMatch(i -> PlayDishes.hit(i, a)))).map(x -> {
            Recipe r = x.recipe();
            PlayDishes.Facts f = x.facts();
            int weight = (season.stream().anyMatch(s -> r.getIngredientSlugs().contains(s)) ? 2 : 0) + (r.getCookCount() >= Math.max(1, popular) ? 2 : 0) + (f.minutes() <= 30 ? 1 : 0) - (recent.contains(x.code()) ? 3 : 0);
            RecipeDtos.CoverCredit c = r.getCoverCredit();
            return new Dish(x.code(), f.name(), f.country(), f.minutes(), f.intro(), f.ing(), f.not(), f.order(), f.hero(), f.kind(), f.focus(), f.timeChecked(), weight, r.getCoverUrl(), r.getId(), r.getSlug(),
                    r.getSourceName() == null ? null : new Source(r.getSourceName(), r.getSourceLicense(), r.getSourceUrl()), c == null ? null : new Credit(c.author(), c.license(), c.sourceUrl()));
        }).toList();
    }

    // ───────── 끝낸 판 ─────────

    static String game(String g) { if (!GAMES.contains(g)) throw ApiException.notFound("놀이"); return g; }
    private static int clamp(Number n, int max) { return n == null ? 0 : (int) Math.max(0, Math.min(max, n.longValue())); }

    /** 같은 판 번호를 다시 보내면 처음 것을 그대로 둔다(끊긴 뒤 다시 보내기) */
    public Saved finish(Long uid, String guest, String game, Done b) {
        Who w = who(uid, b.guest() != null ? b.guest() : guest);
        if (w == null) throw ApiException.invalid("기기 열쇠가 필요해요");
        if (b.id() == null || !PLAY_ID.matcher(b.id()).matches()) throw ApiException.invalid("판 번호가 올바르지 않아요");
        if (b.score() != null && (!Double.isFinite(b.score()) || Math.abs(b.score()) > 1e6)) throw ApiException.invalid("기록이 올바르지 않아요");
        PlayDishes.Live dish = dishes.live().stream().filter(x -> x.code().equals(b.dish())).findFirst().orElseThrow(() -> ApiException.invalid("결과 요리를 찾지 못했어요"));
        Instant now = Instant.now(), at = now;
        // 끊겨서 늦게 보낸 판은 끝낸 때로(하루 안). 앞선 시각은 받지 않는다
        try { if (b.finishedAt() != null) { Instant t = Instant.parse(b.finishedAt()); if (!t.isAfter(now) && t.isAfter(now.minus(Duration.ofDays(1)))) at = t; } } catch (java.time.format.DateTimeParseException ignored) { /* 서버 시각을 쓴다 */ }
        boolean first = true;
        try {
            jdbc.update("insert into play_results(client_play_id, game, user_id, guest_key, dish, recipe_id, play_ms, mistakes, helps, score, slow, to_recipe, finished_at) values (?,?,?,?,?,?,?,?,?,?,?,false,?)",
                    b.id(), game(game), uid, uid == null ? w.key() : null, dish.code(), dish.recipe().getId(), clamp(b.ms(), 3_600_000), clamp(b.mistakes(), 9999), clamp(b.helps(), 9999), b.score(), Boolean.TRUE.equals(b.slow()), Timestamp.from(at));
        } catch (DuplicateKeyException e) { first = false; }
        return new Saved(first, tray(w, Months.today()));
    }

    /** 누른 횟수만 센다. 결과에서 레시피를 열면 그 판에도 표시한다 */
    @Transactional
    public void event(String game, String event, String playId) {
        game(game);
        if (!EVENTS.contains(event)) throw ApiException.invalid("모르는 기록이에요");
        LocalDate d = Months.today();
        if (jdbc.update("update play_counts set n = n + 1 where play_date = ? and game = ? and event = ?", d, game, event) == 0) {
            jdbc.update("insert into play_counts(play_date, game, event, n) select ?, ?, ?, 0 where not exists (select 1 from play_counts where play_date = ? and game = ? and event = ?)", d, game, event, d, game, event);
            jdbc.update("update play_counts set n = n + 1 where play_date = ? and game = ? and event = ?", d, game, event);
        }
        if ("to_recipe".equals(event) && playId != null) jdbc.update("update play_results set to_recipe = true where client_play_id = ? and game = ?", playId, game);
    }

    /** 비회원 기기 기록을 계정으로(상차림 그릇이 그대로 남는다) */
    @Transactional
    public void merge(long uid, String guest) {
        String g = PuzzleService.guest(guest);
        if (g == null) return;
        jdbc.update("update play_results set user_id = ?, guest_key = null where guest_key = ?", uid, g);
        puzzles.claim(uid, g);
    }

    /** '우리 집은 넣어요': 같은 재료에 10건이 모이면 그 요리를 다시 확인할 목록에 올린다(새 판에서는 그대로 낸다) */
    @Transactional
    public void report(Long uid, String guest, String code, String ingredient) {
        Who w = who(uid, guest);
        if (w == null) throw ApiException.invalid("기기 열쇠가 필요해요");
        PlayDishes.Live x = dishes.live().stream().filter(d -> d.code().equals(code)).findFirst().orElseThrow(() -> ApiException.notFound("요리"));
        if (!x.facts().not().contains(ingredient)) throw ApiException.invalid("이 요리에 나온 재료만 알릴 수 있어요");
        String key = (uid != null ? "u" : "g") + w.key();
        if (jdbc.queryForObject("select count(*) from play_reports where content_id = ? and ingredient = ? and who = ?", Integer.class, x.id(), ingredient, key) > 0) return;
        jdbc.update("insert into play_reports(content_id, ingredient, who, created_at) values (?, ?, ?, ?)", x.id(), ingredient, key, Timestamp.from(Instant.now()));
        if (jdbc.queryForObject("select count(*) from play_reports where content_id = ? and ingredient = ?", Integer.class, x.id(), ingredient) >= REPORT_LIMIT)
            jdbc.update("update play_contents set note = ? where id = ?", "'" + ingredient + "'을(를) 넣는다는 알림이 " + REPORT_LIMIT + "건 넘게 모였어요", x.id());
    }

    // ───────── 상차림 · 도감 ─────────

    private static LocalDate kst(Timestamp t) { return t.toInstant().atZone(Months.KST).toLocalDate(); }
    private static Timestamp start(LocalDate d) { return Timestamp.from(Months.startOfDay(d)); }

    /** 날짜 → 그날 놀이에 나온 요리의 레시피 */
    private Map<LocalDate, Set<Long>> played(Who w, LocalDate from) {
        Map<LocalDate, Set<Long>> out = new TreeMap<>();
        if (w == null) return out;
        jdbc.query("select finished_at, recipe_id from play_results where " + w.col() + " = ? and finished_at >= ?", rs -> { out.computeIfAbsent(kst(rs.getTimestamp(1)), k -> new HashSet<>()).add(rs.getLong(2)); }, w.key(), start(from));
        jdbc.query("select p.finished_at, (select min(r.id) from recipes r where r.source_original_id = z.recipe_ref or r.slug = z.recipe_ref) from puzzle_plays p join puzzles z on z.id = p.puzzle_id where p." + w.col() + " = ? and p.state <> 'PLAYING' and p.finished_at >= ?",
                rs -> { out.computeIfAbsent(kst(rs.getTimestamp(1)), k -> new HashSet<>()).add(rs.getLong(2)); }, w.key(), start(from));
        return out;
    }
    private Map<LocalDate, Set<Long>> cooked(Who w, LocalDate from) {
        Map<LocalDate, Set<Long>> out = new HashMap<>();
        if (w != null && w.col().equals("user_id")) jdbc.query("select cooked_at, recipe_id from cook_logs where user_id = ? and cooked_at >= ?", rs -> { out.computeIfAbsent(kst(rs.getTimestamp(1)), k -> new HashSet<>()).add(rs.getLong(2)); }, w.key(), start(from));
        return out;
    }
    private static LocalDate monday(LocalDate d) { return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)); }

    private static Tray week(LocalDate mon, Map<LocalDate, Set<Long>> played, Map<LocalDate, Set<Long>> cooked) {
        List<Bowl> days = mon.datesUntil(mon.plusDays(7)).map(d -> new Bowl(d.toString(), played.containsKey(d), played.containsKey(d) && !Collections.disjoint(played.get(d), cooked.getOrDefault(d, Set.of())))).toList();
        return new Tray(mon.toString(), mon.plusDays(6).toString(), days, (int) days.stream().filter(Bowl::played).count());
    }
    private Tray tray(Who w, LocalDate today) { LocalDate mon = monday(today); return week(mon, played(w, mon), cooked(w, mon)); }

    /** 지난 상(최근 12주, 놀이한 주만) · 만난 요리 */
    @Transactional(readOnly = true)
    public Record record(Long uid, String guest) {
        Who w = who(uid, guest);
        LocalDate mon = monday(Months.today()), from = mon.minusWeeks(12);
        var p = played(w, from);
        var c = cooked(w, from);
        List<Tray> weeks = java.util.stream.IntStream.rangeClosed(0, 12).mapToObj(i -> week(mon.minusWeeks(i), p, c)).filter(t -> t.count() > 0 || t.from().equals(mon.toString())).toList();
        Map<String, LocalDate> met = new HashMap<>();
        if (w != null) jdbc.query("select dish, min(finished_at) from play_results where " + w.col() + " = ? group by dish", rs -> { met.put(rs.getString(1), kst(rs.getTimestamp(2))); }, w.key());
        Set<Long> made = uid == null ? Set.of() : new HashSet<>(jdbc.queryForList("select distinct recipe_id from cook_logs where user_id = ?", Long.class, uid));
        List<PlayDishes.Live> live = dishes.live();
        return new Record(weeks, live.stream().filter(x -> met.containsKey(x.code())).sorted(Comparator.comparing((PlayDishes.Live x) -> met.get(x.code())).reversed())
                .map(x -> new Met(x.code(), x.facts().name(), x.facts().country(), x.recipe().getCoverUrl(), x.recipe().getSlug(), met.get(x.code()).toString(), made.contains(x.recipe().getId()))).toList(), live.size());
    }

    /** 비회원 기록은 90일 동안 쓰지 않으면 지운다 */
    @Scheduled(cron = "0 45 4 * * *", zone = "Asia/Seoul")
    @Transactional
    public void cleanGuests() {
        jdbc.update("delete from play_results where guest_key in (select guest_key from play_results where guest_key is not null group by guest_key having max(finished_at) < ?)", Timestamp.from(Instant.now().minus(Duration.ofDays(90))));
    }
}
