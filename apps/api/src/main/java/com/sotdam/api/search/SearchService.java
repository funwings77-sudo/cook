package com.sotdam.api.search;

import com.sotdam.api.ai.AiLang;
import com.sotdam.api.common.Chosung;
import com.sotdam.api.common.Jamo;
import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeIndex;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.recipe.RecipeTitles;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 찾기 자동완성 · 인기 검색어 · 많이 찾는 레시피.
 *
 * <p>화면 언어(Accept-Language)별로 동작한다: 레시피는 그 언어의 번역 제목과 한국어 원제목 둘 다로 맞추고,
 * 재료는 사전의 다국어 별칭으로 맞춰 그 언어 이름으로 보여 준다. 인기 검색어·많이 찾는 레시피도 언어마다 따로 센다.
 *
 * <p>순위(자동완성): 제목이 같음 100 · 앞부분 88 · 낱말 첫머리 72 · 입력 중인 한글(자모) 앞부분 80 · 초성 앞부분 75 ·
 * 가운데 56 · 초성 가운데 52 · 자모 가운데 48 · 재료 34. 점수가 같으면 검색으로 많이 고른 레시피 → 요리 완료 수 → 사진 → 검수 → 별점.
 * 고르기는 메모리 색인({@link RecipeIndex})으로, 보여 줄 몇 개만 DB 에서 읽는다.
 */
@Service
@Transactional(readOnly = true)
public class SearchService {
    public static final int MAX_TERM = 40;
    private static final Duration CACHE_TTL = Duration.ofMinutes(10);
    private static final Duration DEDUPE = Duration.ofMinutes(30);
    /** 인기 검색어·검색어 제안에 오르려면 서로 다른 사람이 이만큼 찾아야 한다(한 사람의 오타·장난이 남에게 보이지 않게) */
    static final int MIN_PEOPLE = 2;
    /** 검색어로 채울 만한 주재료 묶음(소금·물·기름 같은 양념은 빼고) */
    static final Set<String> MAIN_GROUPS = Set.of("MEAT", "SEAFOOD", "VEGETABLE", "SOY_LEGUME", "DAIRY_EGG", "GRAIN", "FRUIT");

    // ───────── 응답 ─────────
    public record Hit(RecipeDtos.RecipeCard recipe, String match, String ingredient) {}
    /** alias: 대표 이름이 아니라 별칭으로 맞았을 때 그 별칭(화면에는 별칭을 제목으로, 대표 이름을 아래에) */
    public record Ingredient(String slug, String name, long recipeCount, String alias) {}
    public record Autocomplete(String q, String lang, List<String> terms, List<Ingredient> ingredients, List<Hit> recipes, long total) {}
    /** change: UP · DOWN · SAME · NEW (filled 이면 null — 검색이 모자라 인기 레시피로 채운 말) */
    public record TrendTerm(int rank, String term, String change, int diff, boolean filled) {}
    public record Trending(String lang, String basis, List<TrendTerm> terms, List<RecipeDtos.RecipeCard> recipes, Instant updatedAt) {}
    public record LogBody(String q, Long recipeId, String kind) {}

    private final SearchLog.Repo logs;
    private final RecipeIndex index;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final RecipeTitles titles;
    private final UserRepository users;
    @Autowired(required = false)
    private IngredientService ingredients;

    public SearchService(SearchLog.Repo logs, RecipeIndex index, RecipeRepository recipes, RecipeMapper mapper, RecipeTitles titles, UserRepository users) {
        this.logs = logs;
        this.index = index;
        this.recipes = recipes;
        this.mapper = mapper;
        this.titles = titles;
        this.users = users;
    }

    // ───────── 글자 다듬기 ─────────

    /** 보여 줄 검색어: 제어 문자 빼고, 띄어쓰기 하나로, 40자까지 */
    public static String clean(String s) {
        if (s == null) return "";
        String t = Normalizer.normalize(s, Normalizer.Form.NFC).replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").trim();
        return t.codePointCount(0, t.length()) > MAX_TERM ? t.substring(0, t.offsetByCodePoints(0, MAX_TERM)).trim() : t;
    }

    /** 맞춰 보기용 열쇠: 소문자 · 띄어쓰기 없음 */
    public static String key(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
    }

    private static boolean hangulSyllable(char c) { return c >= 0xAC00 && c < 0xAC00 + 11172; }

    /** 한글 입력 도중일 수 있는 말(끝이 한글이거나 홀자모가 있음) — 자모로도 맞춘다 */
    private static boolean jamoQuery(String k) {
        if (k.isEmpty()) return false;
        char last = k.charAt(k.length() - 1);
        return hangulSyllable(last) || Jamo.hasLooseJamo(k);
    }

    // ───────── 언어별 색인(번역 제목 · 자모) ─────────

    /** 색인 한 줄 + 맞춰 보기용 열쇠 */
    record Entry(RecipeIndex.Row row, String koKey, String locTitle, String locKey) {}

    private record Derived(List<RecipeIndex.Row> rows, Map<Long, String> titles, List<Entry> entries) {}

    private final Map<String, Derived> derived = new ConcurrentHashMap<>();
    /** 한국어 제목의 자모(언어와 상관없이 같다) — 필요할 때 만든다 */
    private final Map<Long, String> jamoCache = new ConcurrentHashMap<>();
    private volatile List<RecipeIndex.Row> jamoRows;

    List<Entry> entries(String lang) {
        List<RecipeIndex.Row> rows = index.published();
        Map<Long, String> loc = titles.all(lang);
        Derived d = derived.get(lang);
        if (d != null && d.rows() == rows && d.titles() == loc) return d.entries();
        if (jamoRows != rows) { jamoCache.clear(); jamoRows = rows; }
        List<Entry> out = new ArrayList<>(rows.size());
        for (RecipeIndex.Row r : rows) {
            String lt = loc.get(r.id());
            if (lt != null && (lt.isBlank() || lt.equals(r.title()))) lt = null;
            out.add(new Entry(r, key(r.title()), lt, lt == null ? null : key(lt)));
        }
        List<Entry> list = List.copyOf(out);
        derived.put(lang, new Derived(rows, loc, list));
        return list;
    }

    private String jamo(Entry e) { return jamoCache.computeIfAbsent(e.row().id(), id -> Jamo.of(e.koKey())); }

    private static List<String> avoidOf(User viewer) {
        return viewer == null ? List.of() : viewer.getAvoidIngredients().stream().map(String::toLowerCase).toList();
    }

    private static boolean visible(Entry e, boolean adult, List<String> avoid) {
        if (!adult && e.row().adultOnly()) return false;
        if (!avoid.isEmpty() && e.row().untranslated()) return false; // 원문 레시피는 못 먹는 재료가 있는지 확인하지 못한다
        for (String a : avoid) if (e.row().ingredientNames().contains(a)) return false;
        return true;
    }

    /** /recipes?q= 와 같은 기준으로 맞는가(‘N개 모두 보기’ 수가 결과 화면과 같게) */
    static boolean searchMatch(Entry e, String k, boolean cho, String aliasSlug) {
        if (cho) return e.row().titleChosung().contains(k);
        return e.koKey().contains(k) || e.row().ingredientNames().contains(k)
                || (aliasSlug != null && e.row().ingredientSlugs().contains("|" + aliasSlug + "|"))
                || (e.locKey() != null && e.locKey().contains(k));
    }

    /** 제목 점수(없으면 0) */
    private int titleScore(Entry e, String k, String kj, boolean cho, boolean jq) {
        if (cho) {
            String c = e.row().titleChosung();
            return c.startsWith(k) ? 75 : c.contains(k) ? 52 : 0;
        }
        int best = 0;
        if (e.locKey() != null) best = Math.max(best, direct(e.locKey(), e.locTitle(), k));
        best = Math.max(best, direct(e.koKey(), e.row().title(), k));
        if (best < 80 && jq) {
            String j = jamo(e);
            if (j.startsWith(kj)) best = Math.max(best, 80);
            else if (best == 0 && kj.length() >= 3 && j.contains(kj)) best = 48;
        }
        return best;
    }

    private static int direct(String tkey, String raw, String k) {
        if (tkey.equals(k)) return 100;
        if (tkey.startsWith(k)) return 88;
        if (tkey.contains(k)) return wordStartIn(raw, k) ? 72 : 56;
        return 0;
    }

    /** 제목의 어느 낱말 첫머리부터 k 가 이어지는가(띄어쓰기를 뺀 검색어도) */
    static boolean wordStartIn(String raw, String k) {
        if (raw == null) return false;
        String low = Normalizer.normalize(raw, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        StringBuilder nos = new StringBuilder();
        List<Integer> starts = new ArrayList<>();
        boolean prevSep = true;
        for (int i = 0; i < low.length(); i++) {
            char c = low.charAt(i);
            boolean sep = !Character.isLetterOrDigit(c);
            if (Character.isWhitespace(c)) { prevSep = true; continue; }
            if (!sep && prevSep) starts.add(nos.length());
            nos.append(c);
            prevSep = sep;
        }
        String s = nos.toString();
        for (int st : starts) if (s.startsWith(k, st)) return true;
        return false;
    }

    // ───────── 자동완성 ─────────

    public Autocomplete autocomplete(String q, int size, Long viewerId) {
        String lang = AiLang.requestLang();
        String shown = clean(q);
        String k = key(shown);
        if (k.isEmpty()) return new Autocomplete(shown, lang, List.of(), List.of(), List.of(), 0);
        int n = Math.min(Math.max(size, 1), 10);
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        boolean adult = viewer != null && viewer.isAdultVerified();
        List<String> avoid = avoidOf(viewer);
        List<String> pantry = viewer == null ? List.of() : viewer.getPantry();
        boolean cho = Chosung.isChosungQuery(k);
        boolean jq = !cho && jamoQuery(k);
        String kj = jq ? Jamo.of(k) : k;

        // 재료: 화면 언어의 이름 · 별칭으로만, 앞부분 · 낱말 첫머리부터(가운데는 두 글자부터). 다른 언어 별칭은 정확히 같을 때만
        String aliasSlug = !cho && ingredients != null ? ingredients.exactAliasSlug(shown) : null;
        List<IngMatch> ingMatches = cho ? List.of() : matchIngredients(k, kj, jq, lang, shown, aliasSlug, 8);
        Map<String, String> ingName = new LinkedHashMap<>();
        for (IngMatch m : ingMatches) ingName.put(m.info().slug(), m.display());
        Map<Long, Integer> picks = pickCounts(lang);
        record Scored(Entry e, double s, String match, String ingredient) {}
        List<Scored> scored = new ArrayList<>();
        Map<String, Long> ingCount = new HashMap<>();
        long total = 0;
        for (Entry e : entries(lang)) {
            if (!visible(e, adult, avoid)) continue;
            if (searchMatch(e, k, cho, aliasSlug)) total++;
            for (String slug : ingName.keySet()) if (e.row().ingredientSlugs().contains("|" + slug + "|")) ingCount.merge(slug, 1L, Long::sum);
            int ts = titleScore(e, k, kj, cho, jq);
            String match = ts > 0 ? (cho ? "CHOSUNG" : "TITLE") : null;
            String ing = null;
            if (ts == 0 && !cho) {
                String hitSlug = null;
                for (String slug : ingName.keySet()) if (e.row().ingredientSlugs().contains("|" + slug + "|")) { hitSlug = slug; break; }
                if (hitSlug != null) { ts = hitSlug.equals(aliasSlug) ? 34 : 30; ing = ingName.get(hitSlug); }
                else {
                    String name = ingredientStartingWith(e.row().ingredientNames(), k);
                    if (name != null) { ts = 32; ing = name; }
                }
                if (ing != null) match = "INGREDIENT";
            }
            if (ts == 0) continue;
            RecipeIndex.Row r = e.row();
            double boost = 3 * Math.log10(1 + picks.getOrDefault(r.id(), 0)) + 1.5 * Math.log10(1 + r.cookCount())
                    + (r.hasCover() > 0 ? 2 : 0) + (r.verified() ? 1.5 : 0) + 0.3 * r.rating()
                    - 0.02 * (e.locKey() != null ? e.locKey().length() : e.koKey().length());
            scored.add(new Scored(e, ts + Math.max(-1.9, Math.min(boost, 9.9)), match, ing));
        }
        scored.sort(Comparator.comparingDouble(Scored::s).reversed().thenComparing(x -> x.e().row().id()));
        List<Scored> top = scored.subList(0, Math.min(n, scored.size()));
        Map<Long, RecipeDtos.RecipeCard> cards = new HashMap<>();
        for (var r : index.load(recipes, top.stream().map(x -> x.e().row().id()).toList())) cards.put(r.getId(), mapper.card(r, pantry));
        List<Hit> hits = new ArrayList<>();
        for (Scored x : top) {
            RecipeDtos.RecipeCard c = cards.get(x.e().row().id());
            if (c != null) hits.add(new Hit(c, x.match(), x.ingredient()));
        }
        List<Ingredient> ings = new ArrayList<>();
        // 맞은 정도 → 그 재료를 쓰는 레시피 수 순, 레시피가 없는 재료는 빼고 3개까지
        ingMatches.stream()
                .filter(m -> ingCount.getOrDefault(m.info().slug(), 0L) > 0)
                .sorted(Comparator.comparingInt(IngMatch::score).reversed()
                        .thenComparing(m -> ingCount.getOrDefault(m.info().slug(), 0L), Comparator.reverseOrder()))
                .limit(3)
                .forEach(m -> ings.add(new Ingredient(m.info().slug(), m.display(), ingCount.get(m.info().slug()), m.alias())));
        return new Autocomplete(shown, lang, termSuggestions(lang, k, kj, jq), ings, hits, total);
    }

    record IngMatch(IngredientInfo info, String display, String alias, int score) {}
    /** 재료 한 개의 화면 언어 이름들: [0] 대표 이름, 나머지 그 언어 별칭 */
    private record IngNames(IngredientInfo info, List<String> names, List<String> keys) {}
    private record IngCache(long version, List<IngNames> list) {}
    private final Map<String, IngCache> ingCache = new ConcurrentHashMap<>();

    private List<IngNames> ingNames(String lang) {
        long v = ingredients.version();
        IngCache c = ingCache.get(lang);
        if (c != null && c.version() == v) return c.list();
        List<IngNames> out = new ArrayList<>();
        for (IngredientInfo i : ingredients.all()) {
            List<String> names = new ArrayList<>();
            names.add(localName(i, lang));
            List<String> al = i.aliases() == null ? null : i.aliases().get(lang);
            if (al != null) for (String a : al) if (a != null && !a.isBlank() && !names.contains(a)) names.add(a);
            out.add(new IngNames(i, List.copyOf(names), names.stream().map(SearchService::key).toList()));
        }
        List<IngNames> list = List.copyOf(out);
        ingCache.put(lang, new IngCache(v, list));
        return list;
    }

    /**
     * 재료 맞추기(자동완성): 같음 100 · 앞부분 85 · 입력 중인 한글 앞부분 80 · 낱말 첫머리 70 · 가운데(두 글자부터) 45, 대표 이름이면 +5.
     * 한 글자 검색은 대표 이름의 앞부분만(별칭 "비엔나소시지"가 "비"에 걸려 '소시지'가 뜨지 않게).
     * 다른 언어 별칭은 검색어와 정확히 같을 때만(aliasSlug — 한국어 화면에서 "tofu" → 두부).
     */
    List<IngMatch> matchIngredients(String k, String kj, boolean jq, String lang, String shown, String aliasSlug, int limit) {
        if (ingredients == null) return List.of();
        boolean one = k.codePointCount(0, k.length()) == 1;
        List<IngMatch> out = new ArrayList<>();
        boolean aliasSeen = false;
        for (IngNames n : ingNames(lang)) {
            int best = 0; String hit = null;
            for (int j = 0; j < n.names().size(); j++) {
                if (one && j > 0) break;
                String nk = n.keys().get(j);
                if (nk.isEmpty()) continue;
                int sc = nk.equals(k) ? 100 : nk.startsWith(k) ? 85
                        : jq && Jamo.of(nk).startsWith(kj) ? 80
                        : !one && wordStartIn(n.names().get(j), k) ? 70
                        : !one && nk.contains(k) ? 45 : 0;
                if (sc > 0 && j == 0) sc += 5;
                if (sc > best) { best = sc; hit = n.names().get(j); }
                if (j == 0 && sc > 0) break;   // 대표 이름에 들어 있으면 대표 이름으로(별칭 '비정제 설탕' 대신 흑설탕)
            }
            String display = n.names().get(0);
            if (best == 0 && n.info().slug().equals(aliasSlug)) { best = 100; hit = shown; }
            if (best == 0) continue;
            if (n.info().slug().equals(aliasSlug)) aliasSeen = true;
            out.add(new IngMatch(n.info(), display, hit.equals(display) ? null : hit, best));
        }
        if (aliasSlug != null && !aliasSeen) ingredients.find(aliasSlug).ifPresent(i -> {
            String d = localName(i, lang);
            out.add(new IngMatch(i, d, shown.equals(d) ? null : shown, 100));
        });
        out.sort(Comparator.comparingInt(IngMatch::score).reversed().thenComparing(m -> m.display().length()));
        return out.size() > limit ? out.subList(0, limit) : out;
    }

    /** 재료 이름(화면 언어 별칭이 있으면 그 첫 이름) */
    static String localName(IngredientInfo i, String lang) {
        if (!"ko".equals(lang) && i.aliases() != null) {
            List<String> a = i.aliases().get(lang);
            if (a != null && !a.isEmpty() && a.get(0) != null && !a.get(0).isBlank()) return a.get(0);
        }
        return i.name();
    }

    /** "|두부|간장|" 에서 k 로 시작하는 재료 이름 */
    static String ingredientStartingWith(String names, String k) {
        int at = names.indexOf("|" + k);
        if (at < 0) return null;
        int end = names.indexOf('|', at + 1);
        return end < 0 ? null : names.substring(at + 1, end);
    }

    // ───────── 인기 검색어 · 검색어 제안 · 많이 찾는 레시피 ─────────

    private record Cached<T>(Instant at, List<RecipeIndex.Row> rows, T value) {
        boolean fresh(List<RecipeIndex.Row> now) { return rows == now && Instant.now().isBefore(at.plus(CACHE_TTL)); }
    }

    private record TermStat(String key, String term, long people) {}

    private final Map<String, Cached<List<TermStat>>> termCache = new ConcurrentHashMap<>();
    private final Map<String, Cached<Map<Long, Integer>>> pickCache = new ConcurrentHashMap<>();
    private final Map<String, Cached<Trend>> trendCache = new ConcurrentHashMap<>();

    /** 검색어가 그 언어 화면에서 결과가 있는가(성인 전용은 빼고 센다) */
    boolean hasResults(String lang, String k) {
        if (k.isEmpty()) return false;
        boolean cho = Chosung.isChosungQuery(k);
        String alias = !cho && ingredients != null ? ingredients.exactAliasSlug(k) : null;
        for (Entry e : entries(lang)) if (!e.row().adultOnly() && searchMatch(e, k, cho, alias)) return true;
        return false;
    }

    /** 결과가 있고 초성만이 아닌 검색어인가(남에게 보여도 되는 말) */
    private boolean showable(String lang, TermStat t) {
        return t.people() >= MIN_PEOPLE && !t.term().isBlank() && !Chosung.isChosungQuery(t.key()) && !Jamo.hasLooseJamo(t.key()) && hasResults(lang, t.key());
    }

    private List<TermStat> termStats(String lang, Instant from, Instant to, int limit) {
        List<TermStat> out = new ArrayList<>();
        for (Object[] o : logs.topTerms(lang, from, to, PageRequest.of(0, limit))) {
            if (o[0] == null || o[1] == null) continue;
            out.add(new TermStat((String) o[0], (String) o[1], ((Number) o[2]).longValue()));
        }
        return out;
    }

    /** 최근 30일 많이 찾은(보여도 되는) 검색어 — 자동완성의 검색어 제안 */
    private List<TermStat> popularTerms(String lang) {
        List<RecipeIndex.Row> rows = index.published();
        Cached<List<TermStat>> c = termCache.get(lang);
        if (c != null && c.fresh(rows)) return c.value();
        Instant now = Instant.now();
        List<TermStat> list = termStats(lang, now.minus(Duration.ofDays(30)), now.plusSeconds(60), 400).stream().filter(t -> showable(lang, t)).toList();
        termCache.put(lang, new Cached<>(now, rows, list));
        return list;
    }

    private List<String> termSuggestions(String lang, String k, String kj, boolean jq) {
        List<String> out = new ArrayList<>();
        for (TermStat t : popularTerms(lang)) {
            if (t.key().equals(k)) continue;
            boolean hit = t.key().startsWith(k) || (jq && Jamo.of(t.key()).startsWith(kj));
            if (hit) out.add(t.term());
            if (out.size() >= 3) break;
        }
        return out;
    }

    /** 최근 30일 검색으로 고른 레시피 수(사람 수) — 자동완성 순위에 더한다 */
    private Map<Long, Integer> pickCounts(String lang) {
        List<RecipeIndex.Row> rows = index.published();
        Cached<Map<Long, Integer>> c = pickCache.get(lang);
        if (c != null && c.fresh(rows)) return c.value();
        Map<Long, Integer> m = new HashMap<>();
        for (Object[] o : logs.topPicks(lang, Instant.now().minus(Duration.ofDays(30)), PageRequest.of(0, 1000)))
            m.put(((Number) o[0]).longValue(), ((Number) o[1]).intValue());
        pickCache.put(lang, new Cached<>(Instant.now(), rows, Map.copyOf(m)));
        return m;
    }

    private record Trend(String basis, List<TrendTerm> terms, List<Long> recipeIds, Instant at) {}

    /** 인기 검색어(최근 7일, 그 전 7일과 비교한 순위 변화) + 많이 찾는 레시피 */
    public Trending trending(Long viewerId) {
        String lang = AiLang.requestLang();
        Trend tr = trend(lang);
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        List<String> avoid = avoidOf(viewer);
        List<String> pantry = viewer == null ? List.of() : viewer.getPantry();
        Map<Long, RecipeIndex.Row> byId = new HashMap<>();
        for (RecipeIndex.Row r : index.published()) byId.put(r.id(), r);
        List<Long> ids = tr.recipeIds().stream().filter(id -> {
            RecipeIndex.Row r = byId.get(id);
            return r != null && (avoid.isEmpty() || !r.untranslated()) && avoid.stream().noneMatch(a -> r.ingredientNames().contains(a));
        }).limit(10).toList();
        List<RecipeDtos.RecipeCard> cards = index.load(recipes, ids).stream().map(r -> mapper.card(r, pantry)).toList();
        return new Trending(lang, tr.basis(), tr.terms(), cards, tr.at());
    }

    private Trend trend(String lang) {
        List<RecipeIndex.Row> rows = index.published();
        Cached<Trend> c = trendCache.get(lang);
        if (c != null && c.fresh(rows)) return c.value();
        Instant now = Instant.now();
        Instant weekAgo = now.minus(Duration.ofDays(7));
        List<TermStat> cur = termStats(lang, weekAgo, now.plusSeconds(60), 80).stream().filter(t -> showable(lang, t)).limit(10).toList();
        List<TermStat> prev = termStats(lang, now.minus(Duration.ofDays(14)), weekAgo, 80).stream().filter(t -> showable(lang, t)).toList();
        Map<String, Integer> prevRank = new HashMap<>();
        for (int i = 0; i < prev.size(); i++) prevRank.putIfAbsent(prev.get(i).key(), i + 1);
        List<TrendTerm> terms = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (TermStat t : cur) {
            int rank = terms.size() + 1;
            Integer p = prevRank.get(t.key());
            String change = p == null ? "NEW" : p > rank ? "UP" : p < rank ? "DOWN" : "SAME";
            terms.add(new TrendTerm(rank, t.term(), change, p == null ? 0 : Math.abs(p - rank), false));
            seen.add(t.key());
        }
        String basis = terms.isEmpty() ? "POPULAR" : "SEARCHES";
        // 검색이 아직 적으면 많이 만든 레시피 이름으로 채운다(그 언어 제목이 있는 것만 — 다른 말 화면에 한국어가 섞이지 않게)
        List<Entry> popular = entries(lang).stream().filter(e -> !e.row().adultOnly())
                .sorted(Comparator.comparingInt((Entry e) -> e.row().cookCount()).reversed()
                        .thenComparing(e -> e.row().hasCover(), Comparator.reverseOrder())
                        .thenComparing(e -> e.row().ratingSum(), Comparator.reverseOrder())
                        .thenComparing(e -> e.row().id()))
                .toList();
        for (Entry e : popular) {
            if (terms.size() >= 10) break;
            String term = "ko".equals(lang) ? e.row().title() : e.locTitle();
            if (term == null) continue;
            // 괄호 안 설명은 빼고(“줄기상추(위쑨) 무침” → “줄기상추 무침”), 짧은 이름만 — 검색창에 그대로 넣어 찾는 말이니까
            term = clean(term.replaceAll("\\(.*?\\)|\\[.*?\\]|（.*?）", " "));
            if (term.isEmpty() || term.codePointCount(0, term.length()) > 10 || !hasResults(lang, key(term)) || !seen.add(key(term))) continue;
            terms.add(new TrendTerm(terms.size() + 1, term, null, 0, true));
        }
        // 그 언어 제목 번역이 모자라면: 인기 레시피에 많이 쓰인 재료를 그 언어 이름으로(사전에 그 언어 별칭이 있는 것만)
        if (terms.size() < 10 && !"ko".equals(lang) && ingredients != null) {
            Map<String, Integer> freq = new LinkedHashMap<>();
            for (Entry e : popular.subList(0, Math.min(200, popular.size())))
                for (String slug : e.row().ingredientSlugs().split("[|]")) if (!slug.isBlank()) freq.merge(slug, 1, Integer::sum);
            List<String> slugs = freq.entrySet().stream().sorted(Map.Entry.<String, Integer>comparingByValue().reversed()).map(Map.Entry::getKey).toList();
            for (String slug : slugs) {
                if (terms.size() >= 10) break;
                IngredientInfo info = ingredients.find(slug).orElse(null);
                if (info == null || !MAIN_GROUPS.contains(info.group()) || info.aliases() == null || info.aliases().get(lang) == null || info.aliases().get(lang).isEmpty()) continue;
                String term = clean(localName(info, lang));
                if (term.isEmpty() || !seen.add(key(term))) continue;
                terms.add(new TrendTerm(terms.size() + 1, term, null, 0, true));
            }
        }
        // 많이 찾는 레시피: 최근 7일 검색으로 고른 사람 수 → 모자라면 많이 만든 레시피
        List<Long> ids = new ArrayList<>();
        Map<Long, RecipeIndex.Row> byId = new HashMap<>();
        for (RecipeIndex.Row r : rows) byId.put(r.id(), r);
        for (Object[] o : logs.topPicks(lang, weekAgo, PageRequest.of(0, 40))) {
            long id = ((Number) o[0]).longValue();
            RecipeIndex.Row r = byId.get(id);
            if (r != null && !r.adultOnly() && ids.size() < 20) ids.add(id);
        }
        for (Entry e : popular) { if (ids.size() >= 20) break; if (!ids.contains(e.row().id())) ids.add(e.row().id()); }
        Trend t = new Trend(basis, List.copyOf(terms), List.copyOf(ids), now);
        trendCache.put(lang, new Cached<>(now, rows, t));
        return t;
    }

    // ───────── 기록 ─────────

    private final Map<String, Instant> recent = new ConcurrentHashMap<>();

    /** 가명 열쇠: 로그인 'u:번호', 비로그인은 (IP|브라우저|날짜) 해시 앞 16자 — 원래 IP는 남기지 않는다 */
    static String actor(Long uid, String ip, String ua) {
        if (uid != null) return "u:" + uid;
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest((ip + "|" + ua + "|" + LocalDate.now(ZoneOffset.UTC)).getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder("a:");
            for (int i = 0; i < 8; i++) b.append(String.format("%02x", h[i]));
            return b.toString();
        } catch (Exception e) { return "a:unknown"; }
    }

    /** 기록하면 true, 같은 사람의 30분 안 되풀이·잘못된 값이면 false */
    @Transactional
    public boolean log(LogBody b, Long uid, String ip, String ua) {
        String term = clean(b == null ? null : b.q());
        Long recipeId = b == null ? null : b.recipeId();
        String kind = b != null && "PICK".equalsIgnoreCase(b.kind()) || recipeId != null ? "PICK" : "QUERY";
        if ("QUERY".equals(kind) && term.isEmpty()) return false;
        if ("PICK".equals(kind)) {
            if (recipeId == null || index.published().stream().noneMatch(r -> r.id() == recipeId)) return false;
        }
        String k = key(term);
        if (k.length() > MAX_TERM) k = k.substring(0, MAX_TERM);
        String who = actor(uid, ip == null ? "" : ip, ua == null ? "" : ua);
        String lang = AiLang.requestLang();
        String dk = who + "|" + kind + "|" + lang + "|" + k + "|" + recipeId;
        Instant now = Instant.now();
        Instant last = recent.get(dk);
        if (last != null && now.isBefore(last.plus(DEDUPE))) return false;
        recent.put(dk, now);
        if (recent.size() > 20_000) recent.entrySet().removeIf(x -> now.isAfter(x.getValue().plus(DEDUPE)));
        SearchLog l = new SearchLog();
        l.setKind(kind);
        l.setLang(lang);
        l.setTerm(term.isEmpty() ? null : term);
        l.setTermKey(k.isEmpty() ? null : k);
        l.setRecipeId("PICK".equals(kind) ? recipeId : null);
        l.setActor(who);
        l.setCreatedAt(now);
        logs.save(l);
        return true;
    }

    /** 90일 지난 기록은 지운다(매일 새벽) */
    @Scheduled(cron = "0 30 4 * * *", zone = "Asia/Seoul")
    @Transactional
    public void prune() { logs.deleteOlderThan(Instant.now().minus(Duration.ofDays(90))); }

    /** 시험용: 모아 둔 값 지우기 */
    void clearCaches() { termCache.clear(); pickCache.clear(); trendCache.clear(); recent.clear(); }
}
