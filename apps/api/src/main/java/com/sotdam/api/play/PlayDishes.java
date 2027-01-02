package com.sotdam.api.play;

import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeIndex;
import com.sotdam.api.recipe.RecipeRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * 놀이에 쓰는 요리 사실. 공개(LIVE)이고 · 레시피가 그대로이고 · 사진이 있는 것만 내보낸다.
 * 레시피(제목 · 재료 · 순서 · 시간)가 바뀌면 STALE 로 바꿔 새 판에서 뺀다.
 */
@Component
@Order(81)
public class PlayDishes implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(PlayDishes.class);
    static final String LAUNCH = "설계안 자료 23";
    private static final long KEEP_MS = 60_000;

    /** 검수하는 사실 한 벌. ing = 대표 재료 4개 · not = 이 이름의 어느 레시피에도 없는 재료 */
    public record Facts(String name, String country, int minutes, String intro, List<String> ing, List<String> not, List<String> order,
                        String hero, String kind, List<Integer> focus, boolean timeChecked) {
        public Facts {
            ing = ing == null ? List.of() : List.copyOf(ing);
            not = not == null ? List.of() : List.copyOf(not);
            order = order == null || order.isEmpty() ? null : List.copyOf(order);
        }
        Facts withNot(List<String> n) { return new Facts(name, country, minutes, intro, ing, n, order, hero, kind, focus, timeChecked); }
        /** 정답이 있는 놀이에 쓰이는 사실이 있나(있으면 두 사람이 확인한다) */
        boolean quiz() { return !ing.isEmpty() || !not.isEmpty() || order != null; }
    }
    /** id = 내용 번호 */
    record Live(long id, String code, Facts facts, Recipe recipe) {}

    private final JdbcTemplate jdbc;
    private final RecipeRepository recipes;
    private final RecipeIndex index;
    private volatile List<Live> cache = List.of();
    private volatile long at;

    public PlayDishes(JdbcTemplate jdbc, RecipeRepository recipes, RecipeIndex index) { this.jdbc = jdbc; this.recipes = recipes; this.index = index; }

    /** 처음 낼 요리 23가지(play/dishes.json). 이미 있는 것은 건드리지 않는다 */
    @Override
    public void run(ApplicationArguments args) throws Exception {
        int n = 0;
        for (JsonNode x : Json.MAPPER.readTree(new ClassPathResource("play/dishes.json").getContentAsString(StandardCharsets.UTF_8))) {
            String code = x.get("code").asText();
            if (jdbc.queryForObject("select count(*) from play_contents where code = ?", Integer.class, code) > 0) continue;
            Facts f = Json.read(x.toString(), Seed.class).facts();
            jdbc.update("insert into play_contents(code, recipe_ref, payload_json, status, reviewer, reviewed_at, created_at) values (?, ?, ?, 'LIVE', ?, ?, ?)",
                    code, x.get("ref").asText(), Json.write(f), LAUNCH, Timestamp.from(Instant.now()), Timestamp.from(Instant.now()));
            n++;
        }
        if (n > 0) log.info("놀이방: 요리 사실 {}개 넣음", n);
        forget();
    }

    private record Seed(String code, String ref, String name, String country, int minutes, String intro, List<String> ing, List<String> not,
                        List<String> order, String hero, String kind, List<Integer> focus, boolean timeChecked) {
        Facts facts() { return new Facts(name, country, minutes, intro, ing, not, order, hero, kind, focus, timeChecked); }
    }

    private final java.util.concurrent.atomic.AtomicInteger changed = new java.util.concurrent.atomic.AtomicInteger();
    private final java.util.concurrent.atomic.AtomicBoolean refreshing = new java.util.concurrent.atomic.AtomicBoolean();

    void forget() { changed.incrementAndGet(); at = 0; }

    /** 서버가 뜨면 첫 손님이 기다리지 않게 미리 만들어 둔다 */
    @org.springframework.context.event.EventListener(org.springframework.boot.context.event.ApplicationReadyEvent.class)
    void warm() { refreshLater(); }

    private void refreshLater() {
        if (!refreshing.compareAndSet(false, true)) return;
        Thread.ofVirtual().name("play-dishes").start(() -> {
            try { build(); } catch (RuntimeException e) { log.warn("놀이방: 요리 목록 다시 만들기 실패: {}", e.toString()); } finally { refreshing.set(false); }
        });
    }

    /** 지금 놀이에 낼 수 있는 요리. 1분이 지나면 있던 것을 바로 내고 뒤에서 다시 만든다. 콘솔에서 고친 뒤(at = 0)에는 새로 만들어 낸다 */
    List<Live> live() {
        long t = at;
        if (t == 0) return build();
        if (System.currentTimeMillis() - t >= KEEP_MS) refreshLater();
        return cache;
    }

    private synchronized List<Live> build() {
        if (at != 0 && System.currentTimeMillis() - at < KEEP_MS) return cache; // 기다리는 사이 다른 요청이 만들었다
        int v = changed.get();
        List<Live> out = new ArrayList<>();
        record Row(long id, String code, String ref, String payload, String hash) {}
        for (Row x : jdbc.query("select id, code, recipe_ref, payload_json, recipe_hash from play_contents where status = 'LIVE' order by id",
                (rs, i) -> new Row(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)))) {
            Recipe r = recipe(x.ref()).orElse(null);
            if (r == null || r.getCoverUrl() == null || r.getCoverUrl().isBlank()) continue;
            Facts f = Json.read(x.payload(), Facts.class);
            String h = hash(r);
            if (x.hash() == null) {
                if (f.timeChecked() && f.minutes() != r.getTotalMinutes()) continue; // 확인한 시간과 다르면 맞을 때까지 기다린다
                jdbc.update("update play_contents set recipe_hash = ? where id = ?", h, x.id());
            } else if (!x.hash().equals(h)) {
                jdbc.update("update play_contents set status = 'STALE', note = '레시피가 바뀌었어요. 다시 확인해 주세요' where id = ?", x.id());
                log.info("놀이방: {} 레시피가 바뀌어 다시 확인으로", x.code());
                continue;
            }
            out.add(new Live(x.id(), x.code(), f.withNot(f.not().stream().filter(d -> usedBy(f.name(), d).isEmpty()).toList()), r));
        }
        cache = List.copyOf(out);
        at = System.currentTimeMillis();
        if (v != changed.get() || out.isEmpty()) at = 0; // 만드는 사이에 고쳤거나 아직 레시피가 없으면 다음에 다시
        return cache;
    }

    Optional<Recipe> recipe(String ref) {
        // 'or' 로 묶으면 색인을 못 써 이만 개를 모두 읽는다(운영에서 한 번에 1초) → 하나씩 찾는다
        List<Long> ids = List.of();
        for (String col : List.of("source_original_id", "slug")) if (ids.isEmpty())
            ids = jdbc.queryForList("select id from recipes where " + col + " = ? and status = 'PUBLISHED' and adult_only = false order by id", Long.class, ref);
        return ids.isEmpty() ? Optional.empty() : recipes.findById(ids.get(0));
    }

    static String hash(Recipe r) {
        String s = r.getTitle() + "\n" + r.getTotalMinutes() + "\n" + r.getIngredients().stream().map(RecipeDtos.Ingredient::name).collect(Collectors.joining("|"))
                + "\n" + r.getSteps().stream().map(RecipeDtos.Step::text).collect(Collectors.joining("\n"));
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    // ───────── 같은 재료의 다른 이름 ─────────

    private static final String[][] SAME = {{"계란", "달걀"}, {"소고기", "쇠고기"}, {"돼기고기", "돼지고기"}, {"쇠갈비", "소갈비"}, {"닭고기", "닭"}, {"배추김치", "김치"}, {"진간장", "간장"}, {"양조간장", "간장"}, {"국간장", "간장"},
            {"다진마늘", "마늘"}, {"다진파", "대파"}, {"실파", "대파"}, {"쪽파", "대파"}, {"흰밥", "밥"}, {"찬밥", "밥"}, {"중력분", "밀가루"}, {"박력분", "밀가루"}, {"강력분", "밀가루"}, {"유자식초", "식초"}, {"방울토마토", "토마토"}};
    private static final java.util.regex.Pattern PAREN = java.util.regex.Pattern.compile("\\([^)]*\\)?"), SPACE = java.util.regex.Pattern.compile("\\s+");
    static String canon(String s) {
        String x = SPACE.matcher(PAREN.matcher(s.toLowerCase(Locale.ROOT)).replaceAll("")).replaceAll("");
        for (String[] p : SAME) x = x.replace(p[0], p[1]);
        return x;
    }
    /** ingredient 가 이 재료 이름에 들어 있나. 한 글자(무 · 파)는 다른 낱말에 섞이므로 똑같을 때만 */
    static boolean hit(String ingredientName, String ingredient) {
        String a = canon(ingredientName), b = canon(ingredient);
        return b.length() < 2 ? a.equals(b) : a.contains(b);
    }

    private record Named(String name, RecipeIndex.Row row) {}
    private record Names(List<RecipeIndex.Row> of, List<Named> list) {}
    private volatile Names names;
    /** 공개 레시피의 정리한 이름. 이만 개를 요리마다 다시 정리하지 않게 목록이 바뀔 때만 만든다 */
    private List<Named> named() {
        List<RecipeIndex.Row> of = index.published();
        Names n = names;
        if (n == null || n.of() != of) names = n = new Names(of, of.stream().filter(r -> !r.untranslated()).map(r -> new Named(canon(r.title()), r)).toList());
        return n.list();
    }

    /** 이름에 dish 가 들어간 공개 레시피 가운데 ingredient 를 쓰는 것(있으면 '안 들어가는 재료'로 낼 수 없다) */
    List<String> usedBy(String dish, String ingredient) {
        String d = canon(dish);
        return named().stream().filter(n -> n.name().contains(d)).map(Named::row)
                .filter(r -> Arrays.stream(String.valueOf(r.ingredientNames()).split("[|]")).anyMatch(x -> hit(x, ingredient))).map(RecipeIndex.Row::title).limit(3).toList();
    }
}
