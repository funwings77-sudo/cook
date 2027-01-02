package com.sotdam.api.play;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 오늘의 한 솥. 날짜는 한국 시간 자정에 바뀌고, 정답은 끝나기 전까지 화면에 내려 주지 않는다(판정은 여기서만).
 * 사람이 확인한(APPROVED) 문제만 나가고, 레시피가 공개 · 비주류일 때만 고른다.
 */
@Service
public class PuzzleService {
    private static final Logger log = LoggerFactory.getLogger(PuzzleService.class);
    static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final Pattern GUEST = Pattern.compile("^[A-Za-z0-9-]{16,64}$");

    private final PuzzleRepos.Puzzles puzzles;
    private final PuzzleRepos.Plays plays;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate own;
    private final EntitlementService plans;
    private final PuzzleWords words;
    private final com.sotdam.api.recipe.RecipeIndex index;
    private final int easyPercent;

    public PuzzleService(PuzzleRepos.Puzzles puzzles, PuzzleRepos.Plays plays, RecipeRepository recipes, RecipeMapper mapper, JdbcTemplate jdbc,
                         PlatformTransactionManager tm, EntitlementService plans, PuzzleWords words, com.sotdam.api.recipe.RecipeIndex index,
                         @org.springframework.beans.factory.annotation.Value("${sotdam.play.easy-percent:50}") int easyPercent) {
        this.index = index;
        this.easyPercent = easyPercent;
        this.plans = plans;
        this.words = words;
        this.puzzles = puzzles;
        this.plays = plays;
        this.recipes = recipes;
        this.mapper = mapper;
        this.jdbc = jdbc;
        this.own = new TransactionTemplate(tm);
        this.own.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public record Answer(String name, String country, String story, RecipeDtos.RecipeCard recipe) {}

    /** state: READY(아직 안 풂) | PLAYING | WON | LOST. answer 는 끝난 뒤에만. streak 은 회원만(비회원은 기기에 둔다) */
    public record State(String date, String state, List<String> clues, int total, List<String> options, List<String> wrong, int hints,
                        int score, int triesLeft, Answer answer, PuzzleRules.Streak streak,
                        /** 한국어가 아닐 때: 보이는 재료 · 보기의 그 언어 이름 */ Map<String, String> words,
                        /** 쉬운 버전(B): 재료 2개부터 · 보기 4개 · 점수 숫자 없음 */ boolean easy, /** 처음 보이는 재료 수 */ int start) {}
    public record Past(String date, String state, int score, String answer, boolean open) {}
    /** unlimited = 구독 회원 · leftToday = 오늘 더 열 수 있는 지난 문제 수 */
    public record PastList(List<Past> items, boolean unlimited, int leftToday) {}
    /** 무료로 하루에 열 수 있는 지난 문제 수 */
    static final int PAST_FREE = 1;

    static LocalDate today() { return LocalDate.now(KST); }

    static String guest(String key) {
        if (key == null || key.isBlank()) return null;
        if (!GUEST.matcher(key).matches()) throw ApiException.invalid("기기 열쇠가 올바르지 않아요");
        return key;
    }

    /** 오늘 문제. 아직 확인된 문제가 없으면 null */
    @Transactional
    public State state(Long uid, String guestKey, String past, String lang) {
        LocalDate d = past == null ? today() : pastDay(past);
        Puzzle z = (past == null ? puzzleOf(d) : given(d)).orElse(null);
        if (z == null) return null;
        String g = guest(guestKey);
        if (uid != null && g != null) claim(uid, g);
        PuzzlePlay p = uid != null ? plays.findByPlayDateAndUserId(d, uid).orElse(null)
                : g == null ? null : plays.findByPlayDateAndGuestKeyAndUserIdIsNull(d, g).orElse(null);
        return view(z, p, d, uid, g, lang);
    }

    /** 재료 하나 더 보기. shown = 화면에 보이는 재료 수(두 번 눌려도 한 번만 센다) */
    @Transactional
    public State hint(Long uid, String guestKey, String date, Integer shown, boolean past, String lang) {
        LocalDate d = past ? pastDay(date) : sameDay(date);
        Puzzle z = (past ? given(d) : puzzleOf(d)).orElseThrow(() -> ApiException.notFound("오늘의 문제"));
        String g = guest(guestKey);
        PuzzlePlay p = play(uid, g, d, z);
        int now = PuzzleRules.shown(p.getHints(), p.getWrong().size(), "B".equals(p.getVariant()));
        if ("PLAYING".equals(p.getState()) && now < PuzzleRules.CLUES && (shown == null || shown == now)) p.setHints(p.getHints() + 1);
        plays.save(p);
        return view(z, p, d, uid, g, lang);
    }

    @Transactional
    public State guess(Long uid, String guestKey, String date, String choice, boolean past, String lang) {
        LocalDate d = past ? pastDay(date) : sameDay(date);
        Puzzle z = (past ? given(d) : puzzleOf(d)).orElseThrow(() -> ApiException.notFound("오늘의 문제"));
        if (choice == null || !z.getOptions().contains(choice)) throw ApiException.invalid("보기에 있는 요리를 골라 주세요");
        String g = guest(guestKey);
        PuzzlePlay p = play(uid, g, d, z);
        if ("PLAYING".equals(p.getState()) && !p.getWrong().contains(choice)) {
            if (choice.equals(z.getAnswer())) {
                p.setScore(PuzzleRules.score(p.getHints(), p.getWrong().size()));
                p.setState("WON");
            } else {
                List<String> w = new ArrayList<>(p.getWrong());
                w.add(choice);
                p.setWrong(w);
                if (w.size() >= PuzzleRules.MAX_WRONG) p.setState("LOST");
            }
            if (!"PLAYING".equals(p.getState())) p.setFinishedAt(Instant.now());
        }
        plays.save(p);
        return view(z, p, d, uid, g, lang);
    }

    /** 정답 화면에서 '이 요리 만들기'를 눌렀다(다음 단계로 넘어갈 기준 수치용) */
    @Transactional
    public void opened(Long uid, String guestKey, String date) {
        LocalDate d = parse(date);
        String g = guest(guestKey);
        (uid != null ? plays.findByPlayDateAndUserId(d, uid) : g == null ? Optional.<PuzzlePlay>empty() : plays.findByPlayDateAndGuestKeyAndUserIdIsNull(d, g))
                .filter(p -> !"PLAYING".equals(p.getState())).ifPresent(p -> { p.setOpenedRecipe(true); plays.save(p); });
    }

    static LocalDate parse(String date) {
        try { return LocalDate.parse(String.valueOf(date)); } catch (Exception e) { throw ApiException.invalid("날짜가 올바르지 않아요"); }
    }

    // ───────── 지난 문제(콘솔에서 켠 뒤에만) ─────────

    /** 기획서의 다음 단계 기능: 기준 수치를 확인하고 콘솔에서 켠다. 처음에는 모두 꺼짐 */
    static final List<String> SWITCHES = List.of("PAST", "WEEK", "SCRAMBLE");
    boolean on(String name) { return jdbc.queryForList("select enabled from play_switches where name = ?", Boolean.class, name).stream().anyMatch(Boolean.TRUE::equals); }

    private LocalDate pastDay(String date) {
        LocalDate d = parse(date);
        if (!on("PAST") || !d.isBefore(today())) throw ApiException.notFound("지난 문제");
        return d;
    }

    private Optional<Puzzle> given(LocalDate d) { return jdbc.queryForList("select puzzle_id from puzzle_days where play_date = ?", Long.class, d).stream().findFirst().flatMap(puzzles::findById); }

    private int leftToday(Long uid, String g) {
        Instant from = today().atStartOfDay(KST).toInstant();
        long used = uid != null ? plays.countByUserIdAndLateTrueAndStartedAtGreaterThanEqual(uid, from) : g == null ? 0 : plays.countByGuestKeyAndUserIdIsNullAndLateTrueAndStartedAtGreaterThanEqual(g, from);
        return (int) Math.max(0, PAST_FREE - used);
    }

    /** 지난 60일 문제. 정답은 내가 끝낸 것만. 새로 여는 것은 무료 하루 1개, 구독은 모두 */
    @Transactional(readOnly = true)
    public PastList past(Long uid, String guestKey, String lang) {
        if (!on("PAST")) return new PastList(List.of(), false, 0);
        String g = guest(guestKey);
        record Row(LocalDate day, long puzzle) {}
        List<Row> days = jdbc.query("select play_date, puzzle_id from puzzle_days where play_date < ? order by play_date desc limit 60", (rs, i) -> new Row(rs.getObject(1, LocalDate.class), rs.getLong(2)), today());
        List<LocalDate> ds = days.stream().map(Row::day).toList();
        Map<LocalDate, PuzzlePlay> mine = new HashMap<>();
        if (!ds.isEmpty() && (uid != null || g != null)) (uid != null ? plays.findByUserIdAndPlayDateIn(uid, ds) : plays.findByGuestKeyAndUserIdIsNullAndPlayDateIn(g, ds)).forEach(p -> mine.put(p.getPlayDate(), p));
        boolean all = !"FREE".equals(plans.planOf(uid));
        int left = leftToday(uid, g);
        return new PastList(days.stream().map(r -> {
            PuzzlePlay p = mine.get(r.day());
            boolean end = p != null && !"PLAYING".equals(p.getState());
            return new Past(r.day().toString(), p == null ? "READY" : p.getState(), end ? p.getScore() : 0, end ? puzzles.findById(r.puzzle()).map(z -> words.dish(lang, z.getAnswer())).orElse(null) : null, p != null || all || left > 0);
        }).toList(), all, left);
    }

    /** 그날 문제를 끝까지 풀었나 */
    boolean finished(Long uid, String guestKey, LocalDate d) {
        String g = guest(guestKey);
        return (uid != null ? plays.findByPlayDateAndUserId(d, uid) : g == null ? Optional.<PuzzlePlay>empty() : plays.findByPlayDateAndGuestKeyAndUserIdIsNull(d, g))
                .filter(p -> !"PLAYING".equals(p.getState())).isPresent();
    }

    private LocalDate sameDay(String date) {
        LocalDate d = today();
        if (date != null && !d.toString().equals(date)) throw ApiException.conflict("자정이 지나 새 문제가 나왔어요. 새로 열어 주세요");
        return d;
    }

    private PuzzlePlay play(Long uid, String g, LocalDate d, Puzzle z) {
        if (uid == null && g == null) throw ApiException.invalid("기기 열쇠가 필요해요");
        return (uid != null ? plays.lockUser(d, uid) : plays.lockGuest(d, g)).orElseGet(() -> {
            boolean late = d.isBefore(today());
            if (late && "FREE".equals(plans.planOf(uid)) && leftToday(uid, g) <= 0)
                throw ApiException.limit("지난 문제는 하루에 " + PAST_FREE + "개 풀 수 있어요. 구독하면 모두 풀 수 있어요");
            PuzzlePlay p = new PuzzlePlay();
            p.setLate(late);
            p.setVariant(variant(uid, g));
            p.setPlayDate(d); p.setPuzzleId(z.getId()); p.setUserId(uid); p.setGuestKey(uid == null ? g : null);
            try { return plays.saveAndFlush(p); }
            catch (DataIntegrityViolationException e) { throw ApiException.conflict("방금 누른 것을 처리하고 있어요. 다시 눌러 주세요"); }
        });
    }

    /** 비회원으로 풀다가 로그인하면 그 기기 기록을 계정으로 옮긴다(같은 날 계정 기록이 있으면 계정 것을 둔다) */
    void claim(long uid, String g) {
        List<PuzzlePlay> mine = plays.findByGuestKeyAndUserIdIsNull(g);
        if (mine.isEmpty()) return;
        List<LocalDate> have = plays.playedDays(uid);
        for (PuzzlePlay p : mine) {
            if (have.contains(p.getPlayDate())) { plays.delete(p); continue; }
            p.setUserId(uid);
            p.setGuestKey(null);
            plays.save(p);
        }
        plays.flush();
    }

    Answer answer(Puzzle z, String lang) {
        return new Answer(words.dish(lang, z.getAnswer()), z.getCountry(), words.story(lang, z), recipe(z).map(r -> mapper.card(r, null)).orElse(null));
    }

    /** 쉬운 버전을 볼 사람인가. 같은 사람은 늘 같은 쪽 */
    String variant(Long uid, String g) {
        if (uid == null && g == null) return "A";
        return Math.floorMod((uid != null ? "u" + uid : g).hashCode() * 31 + 17, 100) < easyPercent ? "B" : "A";
    }

    /** 쉬운 버전의 재료 차례: 공개 레시피의 20% 이하에서만 쓰는 재료 둘을 먼저(양파 · 마늘로 시작하지 않는다) */
    private final Map<Long, List<String>> easyClues = new java.util.concurrent.ConcurrentHashMap<>();
    private List<String> easyClues(Puzzle z) {
        return easyClues.computeIfAbsent(z.getId(), k -> {
            var rows = index.published().stream().filter(r -> !r.untranslated()).toList();
            Map<String, Long> n = new HashMap<>();
            for (String c : z.getClues()) n.put(c, rows.stream().filter(r -> r.ingredientNames().contains(c.toLowerCase())).count());
            List<String> rare = z.getClues().stream().filter(c -> n.get(c) * 5 <= rows.size()).limit(2).toList(), out = new ArrayList<>(rare);
            z.getClues().stream().filter(c -> !rare.contains(c)).forEach(out::add);
            return out;
        });
    }

    private State view(Puzzle z, PuzzlePlay p, LocalDate d, Long uid, String g, String lang) {
        boolean easy = "B".equals(p == null ? variant(uid, g) : p.getVariant());
        int hints = p == null ? 0 : p.getHints();
        List<String> wrong = p == null ? List.of() : p.getWrong();
        String st = p == null ? "READY" : p.getState();
        boolean end = "WON".equals(st) || "LOST".equals(st);
        int shown = PuzzleRules.shown(hints, wrong.size(), easy);
        List<String> options = new ArrayList<>(z.getOptions());
        Collections.shuffle(options, new Random(d.toEpochDay() * 31 + 7)); // 모두에게 같은 차례 · 정답 자리는 날마다 다르게
        if (easy) { // 보기 4개: 정답과 앞의 세 개. 이미 고른 것은 남긴다
            List<String> no = options.stream().filter(o -> !o.equals(z.getAnswer())).sorted(java.util.Comparator.comparing(o -> !wrong.contains(o))).limit(PuzzleRules.EASY_OPTIONS - 1L).toList();
            options.removeIf(o -> !o.equals(z.getAnswer()) && !no.contains(o));
        }
        Answer a = null;
        if (end) a = answer(z, lang);
        List<String> clues = List.copyOf((easy ? easyClues(z) : z.getClues()).subList(0, end ? PuzzleRules.CLUES : shown));
        int score = "WON".equals(st) ? p.getScore() : "LOST".equals(st) ? 0 : PuzzleRules.score(hints, wrong.size());
        return new State(d.toString(), st, clues, PuzzleRules.CLUES, options, wrong, hints,
                score, PuzzleRules.MAX_WRONG - wrong.size(), a, uid == null ? null : PuzzleRules.streak(plays.finishedDays(uid), today()), words.visible(lang, clues, options), easy, PuzzleRules.start(easy));
    }

    // ───────── 날마다 문제 고르기 ─────────

    Optional<Recipe> recipe(Puzzle z) {
        // 'or' 로 묶으면 색인을 못 써 이만 개를 모두 읽는다 → 하나씩 찾는다
        List<Long> ids = List.of();
        for (String col : List.of("source_original_id", "slug")) if (ids.isEmpty())
            ids = jdbc.queryForList("select id from recipes where " + col + " = ? and status = 'PUBLISHED' and adult_only = false order by id", Long.class, z.getRecipeRef());
        return ids.isEmpty() ? Optional.empty() : recipes.findById(ids.get(0));
    }

    /** 그날 문제: 정해져 있으면 그것, 없으면 아직 안 나간(또는 가장 오래전에 나간) 확인된 문제 중 요일 난이도에 가까운 것 */
    synchronized Optional<Puzzle> puzzleOf(LocalDate d) {
        List<Long> set = jdbc.queryForList("select puzzle_id from puzzle_days where play_date = ?", Long.class, d);
        if (!set.isEmpty()) return puzzles.findById(set.get(0));
        // 자정 직후 여럿이 함께 열어도 하나만 정해지게: 따로 저장까지 마친 뒤 다음 사람이 본다
        return Optional.ofNullable(own.execute(x -> pick(d)));
    }

    private Puzzle pick(LocalDate d) {
        int want = PuzzleRules.targetDifficulty(d.getDayOfWeek());
        record Last(long id, LocalDate day) {}
        List<Last> last = jdbc.query("select puzzle_id, max(play_date) from puzzle_days group by puzzle_id", (rs, i) -> new Last(rs.getLong(1), rs.getObject(2, LocalDate.class)));
        List<Puzzle> ok = new ArrayList<>(puzzles.findByStatusOrderByIdAsc("APPROVED"));
        ok.sort(java.util.Comparator.<Puzzle, LocalDate>comparing(z -> last.stream().filter(l -> l.id() == z.getId()).map(Last::day).findFirst().orElse(LocalDate.EPOCH), (a, b) -> {
                    // 안 나간 것 먼저. 모두 나갔으면 오래된 주부터
                    return Long.compare(a.toEpochDay() / 28, b.toEpochDay() / 28);
                }).thenComparingInt(z -> Math.abs(z.getDifficulty() - want))
                .thenComparingInt(z -> (z.getCode() + d.getYear()).hashCode()));
        for (Puzzle z : ok) {
            if (recipe(z).isEmpty()) continue;
            jdbc.update("insert into puzzle_days(play_date, puzzle_id) values (?, ?)", d, z.getId());
            log.info("오늘의 한 솥: {} 문제 정함(난이도 {})", d, z.getDifficulty());
            return z;
        }
        return null;
    }

    /** 비회원 기록은 90일만 둔다 */
    @Scheduled(cron = "0 40 4 * * *", zone = "Asia/Seoul")
    @Transactional
    public void cleanGuests() { plays.deleteGuestsBefore(Instant.now().minus(Duration.ofDays(90))); }
}
