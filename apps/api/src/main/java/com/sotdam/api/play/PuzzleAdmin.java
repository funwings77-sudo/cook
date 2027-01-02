package com.sotdam.api.play;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 콘솔: 문제 검수(후보 뽑기 → 사람이 고치고 확인) · 다음 단계로 넘어갈 기준 수치 */
@RestController
@RequestMapping("/api/v1/master/puzzles")
public class PuzzleAdmin {
    private final PuzzleRepos.Puzzles puzzles;
    private final PuzzleService service;
    private final RecipeRepository recipes;
    private final UserRepository users;
    private final JdbcTemplate jdbc;
    private final PlayExtras extras;

    public PuzzleAdmin(PuzzleRepos.Puzzles puzzles, PuzzleService service, RecipeRepository recipes, UserRepository users, JdbcTemplate jdbc, PlayExtras extras) {
        this.extras = extras;
        this.puzzles = puzzles;
        this.service = service;
        this.recipes = recipes;
        this.users = users;
        this.jdbc = jdbc;
    }

    public record View(long id, String answer, String country, List<String> clues, List<String> options, String story, int difficulty, String status,
                       String reviewer, String recipeTitle, String recipeSlug, String recipeCover, String sourceName, String license, List<String> recipeIngredients, List<String> days) {}
    public record Edit(String answer, List<String> clues, List<String> options, String story, Integer difficulty) {}
    /** started = 재료를 더 보거나 답을 고른 사람 · returned = 처음 푼 날에서 7일이 지난 사람 중 7일 뒤로 다시 푼 사람 */
    public record Stats(int days, long started, long finished, long won, long openedRecipe, long cohort, long returned, List<Day> byDay) {}
    public record Day(String date, String answer, long started, long finished, long won, long openedRecipe, double avgScore) {}

    private static String n(String s) { return s.replaceAll("\\s+", ""); }

    /** 내보내기 전 규칙: 재료 6개 · 보기 6개(정답 포함, 겹침 없음) · 이름에 재료가 드러나지 않음 · 이야기 있음 */
    static void check(Puzzle z) {
        if (z.getAnswer() == null || z.getAnswer().isBlank() || z.getAnswer().length() > 60) throw ApiException.invalid("정답 이름을 적어 주세요");
        if (z.getClues().size() != PuzzleRules.CLUES || new HashSet<>(z.getClues()).size() != PuzzleRules.CLUES || z.getClues().stream().anyMatch(c -> c.isBlank() || c.length() > 30))
            throw ApiException.invalid("재료는 겹치지 않게 6개가 필요해요");
        if (z.getOptions().size() != PuzzleRules.OPTIONS || new HashSet<>(z.getOptions()).size() != PuzzleRules.OPTIONS || z.getOptions().stream().anyMatch(c -> c.isBlank() || c.length() > 60))
            throw ApiException.invalid("보기는 겹치지 않게 6개가 필요해요");
        if (!z.getOptions().contains(z.getAnswer())) throw ApiException.invalid("보기에 정답이 들어 있어야 해요");
        for (String c : z.getClues()) if (n(z.getAnswer()).contains(n(c))) throw ApiException.invalid("이름에 재료가 드러나요: " + c);
        if (z.getStory() == null || z.getStory().isBlank() || z.getStory().length() > 300) throw ApiException.invalid("짧은 이야기를 적어 주세요(300자까지)");
        if (z.getDifficulty() < 1 || z.getDifficulty() > 5) throw ApiException.invalid("난이도는 1~5예요");
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<View> list() {
        Map<Long, List<String>> days = new HashMap<>();
        jdbc.query("select puzzle_id, play_date from puzzle_days order by play_date desc", rs -> { days.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(rs.getObject(2, LocalDate.class).toString()); });
        return puzzles.findAll().stream().sorted(Comparator.comparing((Puzzle z) -> List.of("DRAFT", "APPROVED", "HIDDEN").indexOf(z.getStatus())).thenComparing(Puzzle::getId))
                .map(z -> view(z, days.getOrDefault(z.getId(), List.of()))).toList();
    }

    private View view(Puzzle z, List<String> days) {
        Recipe r = service.recipe(z).orElse(null);
        return new View(z.getId(), z.getAnswer(), z.getCountry(), z.getClues(), z.getOptions(), z.getStory(), z.getDifficulty(), z.getStatus(), z.getReviewer(),
                r == null ? null : r.getTitle(), r == null ? null : r.getSlug(), r == null ? null : r.getCoverUrl(), r == null ? null : r.getSourceName(),
                r == null ? null : r.getSourceLicense(), r == null ? List.of() : r.getIngredients().stream().map(i -> i.name()).toList(), days);
    }

    private Puzzle own(long id) { return puzzles.findById(id).orElseThrow(() -> ApiException.notFound("문제")); }

    /** 이미 나간 적이 있는 문제는 바꾸지 않는다(푼 사람의 기록과 어긋난다) */
    @PutMapping("/{id}")
    @Transactional
    public View edit(@PathVariable long id, @RequestBody Edit b) {
        Puzzle z = own(id);
        Integer used = jdbc.queryForObject("select count(*) from puzzle_days where puzzle_id = ?", Integer.class, id);
        if (used != null && used > 0) throw ApiException.conflict("이미 나간 문제는 고칠 수 없어요. 숨길 수는 있어요");
        if (b.answer() != null) z.setAnswer(b.answer().strip());
        if (b.clues() != null) z.setClues(b.clues().stream().map(String::strip).toList());
        if (b.options() != null) z.setOptions(b.options().stream().map(String::strip).toList());
        if (b.story() != null) z.setStory(b.story().strip());
        if (b.difficulty() != null) z.setDifficulty(b.difficulty());
        if ("APPROVED".equals(z.getStatus())) check(z);
        else if (String.valueOf(z.getStory()).length() > 300) throw ApiException.invalid("이야기는 300자까지예요");
        return view(puzzles.save(z), List.of());
    }

    @PostMapping("/{id}/approve")
    @Transactional
    public View approve(@PathVariable long id) {
        Puzzle z = own(id);
        check(z);
        if (service.recipe(z).isEmpty()) throw ApiException.conflict("정답 레시피가 공개 상태가 아니에요");
        z.setStatus("APPROVED");
        z.setReviewer(users.findById(CurrentUser.id()).map(u -> u.getDisplayName()).orElse("관리자"));
        z.setReviewedAt(Instant.now());
        return view(puzzles.save(z), List.of());
    }

    @PostMapping("/{id}/hide")
    @Transactional
    public ResponseEntity<Void> hide(@PathVariable long id) {
        Puzzle z = own(id);
        z.setStatus("HIDDEN");
        puzzles.save(z);
        return ResponseEntity.noContent().build();
    }

    private record Cand(long id, String ref, String name, String country, String summary, Set<String> ings) {}

    /** 후보 뽑기: 출처가 분명한 공개 레시피에서 자동으로 만든다. 확인(approve) 전에는 나가지 않는다 */
    @PostMapping("/candidates")
    @Transactional
    public List<View> candidates(@RequestParam(defaultValue = "10") int size) {
        int want = Math.max(1, Math.min(30, size));
        List<Cand> pool = new ArrayList<>();
        Map<String, Integer> freq = new HashMap<>();
        jdbc.query("select id, source_original_id, title, country, summary, ingredient_names, cover_url from recipes where status = 'PUBLISHED' and source_kind is not null "
                + "and text_language is null and adult_only = false and country <> 'ZZ'", rs -> {
            Set<String> ings = Arrays.stream(String.valueOf(rs.getString(6)).split("[|]")).map(x -> x.replaceAll("\\([^)]*\\)?", "").strip())
                    .filter(x -> !x.isEmpty() && x.length() <= 12 && !x.contains("또는") && !x.contains(",") && !x.matches(".*[0-9:].*")).collect(Collectors.toCollection(LinkedHashSet::new));
            ings.forEach(i -> freq.merge(i, 1, Integer::sum));
            String name = rs.getString(3).replaceAll("\\([^)]*\\)?", "").strip();
            if (rs.getString(2) == null || rs.getString(7) == null || rs.getString(7).isBlank() || ings.size() < PuzzleRules.CLUES || name.length() < 2 || name.length() > 14 || name.matches(".*[0-9].*")) return;
            pool.add(new Cand(rs.getLong(1), rs.getString(2), name, rs.getString(4), rs.getString(5), ings));
        });
        Set<String> usedNames = new HashSet<>(), usedRefs = new HashSet<>();
        puzzles.findAll().forEach(z -> { usedNames.add(n(z.getAnswer())); usedRefs.add(z.getRecipeRef()); });
        Random rnd = new Random();
        Collections.shuffle(pool, rnd);
        Map<String, Integer> perCountry = new HashMap<>();
        List<View> out = new ArrayList<>();
        for (Cand c : pool) {
            if (out.size() >= want) break;
            if (usedRefs.contains(c.ref()) || usedNames.contains(n(c.name())) || perCountry.getOrDefault(c.country(), 0) >= 2) continue;
            if (c.ings().stream().anyMatch(i -> n(c.name()).contains(n(i)))) continue;
            List<String> sorted = c.ings().stream().sorted(Comparator.comparing((String i) -> freq.get(i)).reversed()).toList();
            List<String> clues = new ArrayList<>(sorted.subList(0, 2));
            clues.addAll(sorted.subList(sorted.size() - 4, sorted.size()));
            // 헷갈리는 보기: 같은 나라이거나 재료가 많이 겹치되, 보여 줄 재료를 모두 가진 요리는 뺀다(정답이 둘이 된다)
            List<String> opts = pool.stream().filter(x -> x.id() != c.id() && !n(x.name()).contains(n(c.name())) && !n(c.name()).contains(n(x.name())) && !x.ings().containsAll(clues))
                    .sorted(Comparator.comparing((Cand x) -> -((x.country().equals(c.country()) ? 2 : 0) + x.ings().stream().filter(c.ings()::contains).count())))
                    .map(Cand::name).distinct().limit(5).collect(Collectors.toCollection(ArrayList::new));
            if (opts.size() < 5) continue;
            opts.add(rnd.nextInt(6), c.name());
            Puzzle z = new Puzzle();
            z.setCode("auto-" + c.id()); z.setAnswer(c.name()); z.setCountry(c.country()); z.setClues(clues); z.setOptions(opts);
            z.setStory(c.summary() == null ? "" : c.summary().length() > 300 ? c.summary().substring(0, 300) : c.summary());
            z.setDifficulty("KR".equals(c.country()) ? 2 : 4); z.setRecipeRef(c.ref()); z.setStatus("DRAFT");
            out.add(view(puzzles.save(z), List.of()));
            usedNames.add(n(c.name()));
            perCountry.merge(c.country(), 1, Integer::sum);
        }
        return out;
    }

    public record Switch(String name, boolean enabled) {}

    @GetMapping("/switches")
    public List<Switch> switches() { return PuzzleService.SWITCHES.stream().map(n -> new Switch(n, service.on(n))).toList(); }

    @PutMapping("/switches/{name}")
    @Transactional
    public List<Switch> turn(@PathVariable String name, @RequestBody Switch b) {
        if (!PuzzleService.SWITCHES.contains(name)) throw ApiException.notFound("기능");
        if (jdbc.update("update play_switches set enabled = ? where name = ?", b.enabled(), name) == 0) jdbc.update("insert into play_switches(name, enabled) values (?, ?)", name, b.enabled());
        return switches();
    }

    public record ScrambleEdit(List<String> steps, String status) {}

    @GetMapping("/scrambles")
    public List<PlayExtras.ScrambleAdmin> scrambles() { return extras.scrambles(); }

    @PostMapping("/scrambles/candidates")
    public List<PlayExtras.ScrambleAdmin> scrambleCandidates() { extras.scrambleCandidates(); return extras.scrambles(); }

    @PutMapping("/scrambles/{id}")
    public List<PlayExtras.ScrambleAdmin> saveScramble(@PathVariable long id, @RequestBody ScrambleEdit b) { extras.saveScramble(id, b.steps(), b.status()); return extras.scrambles(); }

    @GetMapping("/stats")
    @Transactional(readOnly = true)
    public Stats stats(@RequestParam(defaultValue = "14") int days) {
        int span = Math.max(1, Math.min(90, days));
        LocalDate today = PuzzleService.today(), from = today.minusDays(span - 1L);
        List<Day> by = jdbc.query("select p.play_date, z.answer, count(*), sum(case when p.state <> 'PLAYING' then 1 else 0 end), sum(case when p.state = 'WON' then 1 else 0 end), "
                        + "sum(case when p.opened_recipe then 1 else 0 end), avg(case when p.state <> 'PLAYING' then cast(p.score as double precision) end) "
                        + "from puzzle_plays p join puzzles z on z.id = p.puzzle_id where p.late = false and p.play_date >= ? group by p.play_date, z.answer order by p.play_date desc",
                (rs, i) -> new Day(rs.getObject(1, LocalDate.class).toString(), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getLong(6), Math.round(rs.getDouble(7) * 10) / 10.0), from);
        Map<String, TreeSet<LocalDate>> who = new HashMap<>();
        jdbc.query("select user_id, guest_key, play_date from puzzle_plays where late = false", rs -> {
            String k = rs.getObject(1) != null ? "u" + rs.getLong(1) : "g" + rs.getString(2);
            who.computeIfAbsent(k, x -> new TreeSet<>()).add(rs.getObject(3, LocalDate.class));
        });
        var cohort = who.values().stream().filter(d -> !d.first().isAfter(today.minusDays(7))).toList();
        long back = cohort.stream().filter(d -> !d.last().isBefore(d.first().plusDays(7))).count();
        return new Stats(span, by.stream().mapToLong(Day::started).sum(), by.stream().mapToLong(Day::finished).sum(), by.stream().mapToLong(Day::won).sum(),
                by.stream().mapToLong(Day::openedRecipe).sum(), cohort.size(), back, by);
    }
}
