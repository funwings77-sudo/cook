package com.sotdam.api.recipe;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Chosung;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 레시피 검색·상세. 운영 규모에서는 검색을 OpenSearch(nori·kuromoji)로 옮기고 이 클래스는 같은 계약을 유지한다.
 */
@Service
@Transactional(readOnly = true)
public class RecipeService {
    public record Query(String q, String category, String country, String level, Integer maxMinutes, List<String> have,
                        String sort, int page, int size) {}

    public record PageResult<T>(List<T> items, int page, int size, long total) {}

    /** v3(B1) 검색 확장: 제외 재료·식단·알레르기 없음·1인분 재료비 상한·식단 역할·인원(재료비 다시 계산) */
    public record Filters(List<String> exclude, List<String> diets, List<String> allergenFree, Integer maxCostKrw, String course,
                          Integer servings, String region, Boolean sponsored,
                          // v6: 조리법 · 1인분 열량 상한 · 출처(PUBLIC 공개 레시피만 / CREATOR 크리에이터 레시피만)
                          String cookingMethod, Integer maxKcal, String source,
                          // 테마(RecipeThemes.CODES) · 단계 사진이 있는 레시피만
                          String theme, Boolean stepPhotos) {
        public Filters(List<String> exclude, List<String> diets, List<String> allergenFree, Integer maxCostKrw, String course,
                       Integer servings, String region, Boolean sponsored, String cookingMethod, Integer maxKcal, String source) {
            this(exclude, diets, allergenFree, maxCostKrw, course, servings, region, sponsored, cookingMethod, maxKcal, source, null, null);
        }
        public Filters(List<String> exclude, List<String> diets, List<String> allergenFree, Integer maxCostKrw, String course, Integer servings) {
            this(exclude, diets, allergenFree, maxCostKrw, course, servings, null, null);
        }
        public Filters(List<String> exclude, List<String> diets, List<String> allergenFree, Integer maxCostKrw, String course,
                       Integer servings, String region, Boolean sponsored) {
            this(exclude, diets, allergenFree, maxCostKrw, course, servings, region, sponsored, null, null, null);
        }
    }

    public static final List<String> COOKING_METHODS = List.of("BOIL", "STIR_FRY", "STEAM", "GRILL", "FRY", "OTHER");

    /** 재료 사전(다국어 별칭 → slug). 검색어 "tofu", "豆腐"도 두부 레시피를 찾게 한다. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.sotdam.api.discovery.IngredientService ingredientDict;

    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final EntitlementService entitlements;
    private final UserRepository users;

    @org.springframework.beans.factory.annotation.Autowired
    private RecipeIndex index;

    /** 화면 언어의 번역 제목 — 영어 화면에서 "kimchi stew"로도 김치찌개를 찾게 */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private RecipeTitles titles;

    /** 화면 언어(한국어가 아닐 때) 번역 제목에 검색어가 들어 있는 레시피 id(많으면 앞 1000개) */
    List<Long> localizedTitleIds(String q) {
        if (titles == null || q == null || q.isBlank()) return List.of();
        String lang = com.sotdam.api.ai.AiLang.requestLang();
        if ("ko".equals(lang)) return List.of();
        String k = com.sotdam.api.search.SearchService.key(q);
        if (k.isEmpty()) return List.of();
        List<Long> out = new ArrayList<>();
        for (var e : titles.all(lang).entrySet()) {
            if (e.getValue() != null && com.sotdam.api.search.SearchService.key(e.getValue()).contains(k)) {
                out.add(e.getKey());
                if (out.size() >= 1000) break;
            }
        }
        return out;
    }

    public RecipeService(RecipeRepository recipes, RecipeMapper mapper, EntitlementService entitlements, UserRepository users) {
        this.recipes = recipes;
        this.mapper = mapper;
        this.entitlements = entitlements;
        this.users = users;
    }

    public PageResult<RecipeDtos.RecipeCard> search(Query q, Long viewerId) { return search(q, null, viewerId); }

    public PageResult<RecipeDtos.RecipeCard> search(Query q, Filters f, Long viewerId) {
        Integer people = f == null ? null : f.servings();
        String aliasSlug = ingredientDict != null && q.q() != null && !q.q().isBlank() ? ingredientDict.exactAliasSlug(q.q()) : null;
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        boolean adult = viewer != null && viewer.isAdultVerified();
        List<String> avoid = viewer == null ? List.of() : viewer.getAvoidIngredients();
        List<String> pantry = q.have() != null && !q.have().isEmpty() ? q.have() : (viewer == null ? List.of() : viewer.getPantry());
        List<Long> locIds = q.q() == null || Chosung.isChosungQuery(q.q().replace(" ", "")) ? List.of() : localizedTitleIds(q.q());

        int size = Math.min(Math.max(q.size(), 1), 50);
        boolean byHave = q.have() != null && !q.have().isEmpty();
        // 거르기 · 정렬은 메모리 색인으로 하고 보여 줄 것만 DB 에서 읽는다 — 2만 개를 DB 에서 통째로 정렬하면 서버에서 수십 초가 걸린다
        var match = matcher(q, f, adult, avoid, aliasSlug, java.util.Set.copyOf(locIds));
        List<RecipeIndex.Row> found = index.published().stream()
                .filter(r -> !byHave || !r.untranslated()) // 원문 레시피는 가진 재료와 견줄 수 없다
                .filter(match).sorted(order(q.sort())).toList();
        if (byHave) {
            // 가진 재료 검색: 후보를 넉넉히 가져와 "가진 재료 수"로 다시 정렬
            List<RecipeDtos.RecipeCard> all = index.load(recipes, found.stream().map(RecipeIndex.Row::id).toList()).stream().map(r -> mapper.card(r, pantry, people))
                    .filter(c -> c.haveCount() != null && c.haveCount() > 0)
                    .sorted(Comparator.comparing((RecipeDtos.RecipeCard c) -> (double) c.haveCount() / Math.max(1, c.totalIngredients())).reversed())
                    .toList();
            int from = Math.min(q.page() * size, all.size());
            return new PageResult<>(all.subList(from, Math.min(from + size, all.size())), q.page(), size, all.size());
        }
        List<Long> ids = found.stream().skip((long) Math.max(q.page(), 0) * size).limit(size).map(RecipeIndex.Row::id).toList();
        return new PageResult<>(index.load(recipes, ids).stream().map(r -> mapper.card(r, pantry, people)).toList(), q.page(), size, found.size());
    }

    /** 나라 조건: 쉼표로 여러 개('KR,JP') — 하나라도 맞으면 보인다. 비면 모든 나라 */
    public static java.util.Set<String> countries(String csv) {
        return csv == null ? java.util.Set.of() : java.util.Arrays.stream(csv.split(",")).map(s -> s.trim().toUpperCase(java.util.Locale.ROOT))
                .filter(s -> !s.isEmpty()).limit(300).collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

    /** 찾기 조건 → 색인 한 줄이 맞는지 */
    private java.util.function.Predicate<RecipeIndex.Row> matcher(Query q, Filters f, boolean adult, List<String> avoid, String aliasSlug, java.util.Set<Long> locIds) {
        List<java.util.function.Predicate<RecipeIndex.Row>> ps = new ArrayList<>();
        if (!adult) ps.add(r -> !r.adultOnly());
        if (q.category() != null) ps.add(r -> q.category().equals(r.category()));
        var cs = countries(q.country());
        if (!cs.isEmpty()) ps.add(r -> cs.contains(r.country()));
        if (q.level() != null) ps.add(r -> q.level().equals(r.difficulty()));
        if (q.maxMinutes() != null) ps.add(r -> r.totalMinutes() <= q.maxMinutes());
        if (q.q() != null && !q.q().isBlank()) {
            String k = q.q().replace(" ", "").toLowerCase();
            if (Chosung.isChosungQuery(k)) ps.add(r -> r.titleChosung().contains(k));
            // 제목(대소문자 구별 없이) · 재료 이름 · (다국어 별칭이 맞는) 재료 · 화면 언어 번역 제목
            else ps.add(r -> r.title().replace(" ", "").toLowerCase().contains(k) || r.ingredientNames().contains(k)
                    || aliasSlug != null && r.ingredientSlugs().contains("|" + aliasSlug + "|") || locIds.contains(r.id()));
        }
        // 번역하지 않은 원문 레시피는 재료를 확인하지 못한다: 못 먹는 재료·뺄 재료·알레르기를 고르면 보여 주지 않는다
        if (!avoid.isEmpty() || f != null && (any(f.exclude()) || any(f.allergenFree()) || any(f.diets()))) ps.add(r -> !r.untranslated());
        for (String a : avoid) { String x = a.toLowerCase(); ps.add(r -> !r.ingredientNames().contains(x)); }
        if (f == null) return r -> ps.stream().allMatch(p -> p.test(r));
        if (f.exclude() != null) for (String x : f.exclude()) {
            if (x == null || x.isBlank()) continue;
            String name = x.trim().toLowerCase(), slug = ingredientDict == null ? null : ingredientDict.matchSlug(x);
            ps.add(r -> !r.ingredientNames().contains(name) && (slug == null || !r.ingredientSlugs().contains("|" + slug + "|")));
        }
        if (f.diets() != null) for (String d : f.diets()) if (d != null && !d.isBlank()) { String x = "|" + d.trim() + "|"; ps.add(r -> r.diets().contains(x)); }
        if (f.allergenFree() != null) for (String a : f.allergenFree()) if (a != null && !a.isBlank()) { String x = "|" + a.trim() + "|"; ps.add(r -> !r.allergens().contains(x)); }
        if (f.maxCostKrw() != null) ps.add(r -> r.costPerServingKrw() != null && r.costPerServingKrw() <= f.maxCostKrw());
        if (f.course() != null && !f.course().isBlank()) { String x = f.course().trim().toUpperCase(); ps.add(r -> x.equals(r.course())); }
        // v4(S1): 향토 지역 · 협찬 레시피 빼기(sponsored=false)
        // 지역은 쉼표로 여러 개(같은 나라 안 다중 선택) — 하나라도 맞으면 보인다
        if (f.region() != null && !f.region().isBlank()) {
            List<String> rs = java.util.Arrays.stream(f.region().split(",")).map(String::trim).filter(s -> !s.isEmpty()).distinct().limit(30).toList();
            // NONE = 지역이 적혀 있지 않은 레시피
            boolean none = rs.contains("NONE");
            if (!rs.isEmpty()) ps.add(r -> r.region() == null || r.region().isBlank() ? none : rs.contains(r.region()));
        }
        if (f.sponsored() != null) ps.add(r -> f.sponsored() == (r.sponsorBriefId() != null));
        // v6: 조리법 · 열량 상한(공식 열량, 없으면 추정 1인분 열량 — 모르는 레시피는 빠진다) · 출처
        if (f.cookingMethod() != null && !f.cookingMethod().isBlank()) { String x = f.cookingMethod().trim().toUpperCase(); ps.add(r -> x.equals(r.cookingMethod())); }
        if (f.maxKcal() != null) ps.add(r -> r.kcalPerServing() != null && r.kcalPerServing() <= f.maxKcal());
        if ("PUBLIC".equalsIgnoreCase(f.source())) ps.add(r -> r.sourceKind() != null);
        if ("CREATOR".equalsIgnoreCase(f.source())) ps.add(r -> r.sourceKind() == null);
        if (Boolean.TRUE.equals(f.stepPhotos())) ps.add(RecipeIndex.Row::stepPhotos);
        if (f.theme() != null && !f.theme().isBlank()) { String x = "|" + f.theme().trim().toUpperCase() + "|"; ps.add(r -> r.themes().contains(x)); }
        return r -> ps.stream().allMatch(p -> p.test(r));
    }

    /** 사진 있는 레시피를 먼저(같은 순서 기준 안에서). 사진 없는 공개 레시피는 그림 표지로 뒤에 나온다 */
    private static Comparator<RecipeIndex.Row> order(String sort) {
        Comparator<RecipeIndex.Row> newest = Comparator.comparingLong(RecipeIndex.Row::id).reversed();
        Comparator<RecipeIndex.Row> by = switch (sort == null ? "VERIFIED" : sort) {
            case "POPULAR" -> Comparator.comparingInt(RecipeIndex.Row::cookCount).reversed();
            case "NEW" -> Comparator.comparing(RecipeIndex.Row::publishedAt, Comparator.nullsLast(Comparator.<java.time.Instant>naturalOrder())).reversed();
            // v6 열량 낮은 순: 1인분 열량을 모르는 레시피는 뒤로
            case "KCAL_ASC" -> Comparator.comparing(RecipeIndex.Row::kcalPerServing, Comparator.nullsLast(Comparator.<Integer>naturalOrder()));
            default -> Comparator.comparing(RecipeIndex.Row::verified).reversed().thenComparing(Comparator.comparingLong(RecipeIndex.Row::ratingSum).reversed());
        };
        return Comparator.comparingInt(RecipeIndex.Row::hasCover).reversed().thenComparing(by).thenComparing(newest);
    }

    public Recipe load(String idOrSlug) {
        return (idOrSlug.matches("\\d+") ? recipes.findById(Long.parseLong(idOrSlug)) : recipes.findBySlug(idOrSlug))
                .orElseThrow(() -> ApiException.notFound("레시피"));
    }

    public RecipeDtos.RecipeDetail detail(String idOrSlug, Long viewerId) {
        Recipe r = load(idOrSlug);
        boolean owner = viewerId != null && viewerId.equals(r.getCreatorId());
        if (!"PUBLISHED".equals(r.getStatus()) && !owner) throw ApiException.notFound("레시피");
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        if (r.isAdultOnly() && !owner && (viewer == null || !viewer.isAdultVerified())) throw ApiException.adultRequired();
        boolean locked = !entitlements.canReadFully(viewerId, r);
        return mapper.detail(r, viewer == null ? List.of() : viewer.getPantry(), locked);
    }

    /** 볼 수 있는 공개 레시피 후보(성인·못 먹는 재료 필터). 수만 건이 넘으면 OpenSearch more_like_this로 옮긴다. */
    /** 보는 사람에게 보이는 공개 레시피 색인(성인 전용·피하는 재료 거름) — 고르기는 색인으로, 보여 줄 것만 DB 에서 읽는다 */
    private List<RecipeIndex.Row> visibleCandidates(User viewer) {
        boolean adult = viewer != null && viewer.isAdultVerified();
        List<String> avoid = viewer == null ? List.of() : viewer.getAvoidIngredients().stream().map(String::toLowerCase).toList();
        return index.published().stream()
                .filter(r -> adult || !r.adultOnly())
                .filter(r -> avoid.isEmpty() || !r.untranslated() && avoid.stream().noneMatch(a -> r.ingredientNames().contains(a)))
                .toList();
    }

    private static boolean any(List<String> l) { return l != null && l.stream().anyMatch(x -> x != null && !x.isBlank()); }

    static java.util.Set<String> ingredientSet(String names) {
        java.util.Set<String> out = new java.util.HashSet<>();
        for (String x : names.split("[|]")) if (!x.isBlank()) out.add(x);
        return out;
    }

    static java.util.Set<String> ingredientSet(Recipe r) {
        java.util.Set<String> out = new java.util.HashSet<>();
        for (String x : r.getIngredientNames().split("[|]")) if (!x.isBlank()) out.add(x);
        return out;
    }

    /** 재료 겹침(자카드) 60% + 같은 분류 20% + 같은 나라 10% + 같은 난이도 10% */
    /** 재료 겹침(자카드) 60% + 같은 분류 20% + 같은 나라 10% + 같은 난이도 10% (색인 한 줄과 비교) */
    static double similarity(Recipe a, java.util.Set<String> x, RecipeIndex.Row b) {
        var y = ingredientSet(b.ingredientNames());
        var inter = new java.util.HashSet<>(x); inter.retainAll(y);
        var union = new java.util.HashSet<>(x); union.addAll(y);
        double jac = union.isEmpty() ? 0 : (double) inter.size() / union.size();
        return 0.6 * jac + (a.getCategory().equals(b.category()) ? 0.2 : 0) + (a.getCountry().equals(b.country()) ? 0.1 : 0)
                + (a.getDifficulty().equals(b.difficulty()) ? 0.1 : 0);
    }

    static double similarity(Recipe a, Recipe b) {
        var x = ingredientSet(a); var y = ingredientSet(b);
        var inter = new java.util.HashSet<>(x); inter.retainAll(y);
        var union = new java.util.HashSet<>(x); union.addAll(y);
        double jac = union.isEmpty() ? 0 : (double) inter.size() / union.size();
        return 0.6 * jac + (a.getCategory().equals(b.getCategory()) ? 0.2 : 0) + (a.getCountry().equals(b.getCountry()) ? 0.1 : 0)
                + (a.getDifficulty().equals(b.getDifficulty()) ? 0.1 : 0);
    }

    public List<RecipeDtos.RecipeCard> similarTo(String idOrSlug, int size, Long viewerId) {
        Recipe base = load(idOrSlug);
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        List<String> pantry = viewer == null ? List.of() : viewer.getPantry();
        int n = Math.min(Math.max(size, 1), 12);
        var x = ingredientSet(base);
        record Scored(RecipeIndex.Row r, double s) {}
        List<Long> ids = visibleCandidates(viewer).stream().filter(r -> r.id() != base.getId())
                .map(r -> new Scored(r, similarity(base, x, r)))
                .sorted(Comparator.comparingDouble(Scored::s).reversed().thenComparing(sc -> sc.r().ratingSum(), Comparator.reverseOrder()))
                .limit(n).map(sc -> sc.r().id()).toList();
        return index.load(recipes, ids).stream().map(r -> mapper.card(r, pantry)).toList();
    }

    /** 글자 2개 묶음(bigram) 겹침 비율(Dice) */
    static double dice(String a, String b) {
        if (a.length() < 2 || b.length() < 2) return a.isEmpty() || b.isEmpty() ? 0 : (b.contains(a) || a.contains(b) ? 0.5 : 0);
        java.util.List<String> x = new ArrayList<>(), y = new ArrayList<>();
        for (int i = 0; i < a.length() - 1; i++) x.add(a.substring(i, i + 2));
        for (int i = 0; i < b.length() - 1; i++) y.add(b.substring(i, i + 2));
        int hit = 0;
        java.util.List<String> pool = new ArrayList<>(y);
        for (String g : x) if (pool.remove(g)) hit++;
        return 2.0 * hit / (x.size() + y.size());
    }

    /**
     * 검색 0건일 때 보여 줄 레시피. 오타·띄어쓰기·초성 일부만 맞아도 찾도록
     * 제목 bigram 유사도, 초성 유사도, 재료 이름 일치를 합산한다. 하나도 없으면 인기 레시피.
     */
    public List<RecipeDtos.RecipeCard> suggest(String q, int size, Long viewerId) {
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        List<String> pantry = viewer == null ? List.of() : viewer.getPantry();
        int n = Math.min(Math.max(size, 1), 12);
        String k = q == null ? "" : q.replace(" ", "").toLowerCase();
        String kCho = Chosung.isChosungQuery(k) ? k : Chosung.of(k);
        List<String> tokens = q == null ? List.of() : java.util.Arrays.stream(q.toLowerCase().split("[ \t]+")).filter(t -> t.length() >= 1).toList();
        List<RecipeIndex.Row> all = visibleCandidates(viewer);
        java.util.Map<Long, String> loc = titles == null ? java.util.Map.of() : titles.all(com.sotdam.api.ai.AiLang.requestLang());
        record Scored(RecipeIndex.Row r, double s) {}
        List<Long> ids = all.stream().map(r -> {
            String t = r.title().replace(" ", "").toLowerCase();
            double s = dice(k, t) + 0.6 * dice(kCho, r.titleChosung());
            String lt = loc.get(r.id());
            if (lt != null) s = Math.max(s, dice(k, com.sotdam.api.search.SearchService.key(lt)));
            for (String tok : tokens) if (r.ingredientNames().contains("|" + tok) ) s += 0.4;
            return new Scored(r, s);
        }).filter(x -> x.s() >= 0.25).sorted(Comparator.comparingDouble(Scored::s).reversed()).limit(n).map(x -> x.r().id()).toList();
        List<RecipeDtos.RecipeCard> hits = index.load(recipes, ids).stream().map(r -> mapper.card(r, pantry)).toList();
        if (!hits.isEmpty()) return hits;
        return search(new Query(null, null, null, null, null, null, "POPULAR", 0, n), viewerId).items();
    }
}
