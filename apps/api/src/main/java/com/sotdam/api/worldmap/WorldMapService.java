package com.sotdam.api.worldmap;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.oldbook.OldBookService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeIndex;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.recipe.RecipeService.PageResult;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 세계 레시피 지도: 공개 레시피를 나라 · 향토 지역 · 음식 종류로 모은다. 모두 실제 레시피를 센 값이다 */
@Service
public class WorldMapService {
    /** 거르기. old = 저작권이 끝난 옛 요리책 레시피만 · photo = 완성 사진이 있는 것만 */
    public record Filter(String type, String q, boolean old, boolean photo) {
        boolean none() { return type == null && q.isEmpty() && !old && !photo; }
    }
    public record Dish(long id, String slug, String title) {}
    /** 나라 핀 하나. main = 가장 많은 음식 종류(핀 그림) */
    public record Pin(String code, int count, String main, Map<String, Integer> types, Dish top, List<Region> regions) {}
    /** 향토 지역 핀(지도를 키우면 보인다) */
    public record Region(String name, int count, String main) {}
    public record World(int total, int countries, Map<String, Integer> types, List<Pin> pins) {}
    public record Named(String name, int count) {}
    public record Book(String code, String title, int year, boolean about, int count) {}
    public record Country(String code, int count, int rank, int ofCountries, int withPhoto, int withStepPhotos, int untranslated, Integer avgMinutes, Integer avgKcal,
                          int quick, Map<String, Integer> types, Map<String, Integer> levels, Map<String, Integer> methods, List<Named> ingredients, List<Named> regions,
                          List<Book> books, List<RecipeDtos.RecipeCard> picks, Dish fastest, Dish longest) {}

    private record Tagged(RecipeIndex.Row r, FoodType type) {}
    private record Snapshot(List<RecipeIndex.Row> from, List<Tagged> rows, World world) {}

    private final RecipeIndex index;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final OldBookService books;
    private volatile Snapshot snap;

    public WorldMapService(RecipeIndex index, RecipeRepository recipes, RecipeMapper mapper, OldBookService books) {
        this.index = index; this.recipes = recipes; this.mapper = mapper; this.books = books;
    }

    static Filter filter(String type, String q, boolean old, boolean photo) {
        String t = type == null || type.isBlank() ? null : type.toUpperCase(Locale.ROOT);
        if (t != null && Arrays.stream(FoodType.values()).noneMatch(x -> x.name().equals(t))) throw ApiException.invalid("음식 종류가 올바르지 않아요.");
        String s = q == null ? "" : q.strip().toLowerCase(Locale.ROOT);
        return new Filter(t, s.length() > 40 ? s.substring(0, 40) : s, old, photo);
    }

    /** 색인이 그대로면 종류를 다시 정하지 않는다 */
    private Snapshot snapshot() {
        List<RecipeIndex.Row> rows = index.published();
        Snapshot s = snap;
        if (s != null && s.from() == rows) return s;
        List<Tagged> out = new ArrayList<>(rows.size());
        for (var r : rows) if (!r.adultOnly() && r.country().matches("[A-Za-z]{2}") && !r.country().equalsIgnoreCase("ZZ")) out.add(new Tagged(r, FoodType.of(r)));
        return snap = new Snapshot(rows, out, count(out));
    }

    private List<Tagged> pick(Snapshot s, Filter f, String country) {
        Set<Long> old = f.old() ? books.ids() : null;
        String[] words = f.q().isEmpty() ? new String[0] : f.q().split("\\s+");
        return s.rows().stream().filter(t -> (country == null || t.r().country().equalsIgnoreCase(country)) && (f.type() == null || t.type().name().equals(f.type()))
                && (!f.photo() || t.r().hasCover() > 0) && (old == null || old.contains(t.r().id())) && has(t.r(), words)).toList();
    }

    /** 낱말이 모두 이름 · 재료 · 지역 어딘가에 있어야 한다 */
    private static boolean has(RecipeIndex.Row r, String[] words) {
        for (String w : words) {
            if (!r.title().toLowerCase(Locale.ROOT).contains(w) && !r.ingredientNames().toLowerCase(Locale.ROOT).contains(w) && !(r.region() != null && r.region().toLowerCase(Locale.ROOT).contains(w))) return false;
        }
        return true;
    }

    /** 대표: 번역된 것 → 사진 → 별점 · 만든 사람 수 → 먼저 실린 것 */
    private static final Comparator<Tagged> BEST = Comparator.comparing((Tagged t) -> t.r().untranslated()).thenComparing(t -> t.r().hasCover() == 0)
            .thenComparing(t -> -t.r().rating() * Math.min(5, t.r().ratingCount())).thenComparing(t -> -t.r().cookCount()).thenComparing(t -> t.r().id());

    private static World count(List<Tagged> rows) {
        Map<String, List<Tagged>> by = new HashMap<>();
        for (Tagged t : rows) by.computeIfAbsent(t.r().country().toUpperCase(Locale.ROOT), k -> new ArrayList<>()).add(t);
        List<Pin> pins = new ArrayList<>();
        by.forEach((code, l) -> {
            Map<String, Integer> types = types(l);
            Map<String, List<Tagged>> regions = new java.util.TreeMap<>();
            for (Tagged t : l) if (t.r().region() != null && !t.r().region().isBlank()) regions.computeIfAbsent(t.r().region(), k -> new ArrayList<>()).add(t);
            var top = l.stream().min(BEST).orElseThrow().r();
            pins.add(new Pin(code, l.size(), main(types), types, new Dish(top.id(), null, top.title()),
                    regions.entrySet().stream().map(e -> new Region(e.getKey(), e.getValue().size(), main(types(e.getValue())))).sorted(Comparator.comparingInt(Region::count).reversed()).toList()));
        });
        pins.sort(Comparator.comparingInt(Pin::count).reversed().thenComparing(Pin::code));
        return new World(rows.size(), pins.size(), types(rows), pins);
    }

    private static String main(Map<String, Integer> types) {
        return types.entrySet().stream().filter(e -> !e.getKey().equals("ETC")).max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse("ETC");
    }

    private static Map<String, Integer> types(List<Tagged> l) {
        EnumMap<FoodType, Integer> m = new EnumMap<>(FoodType.class);
        for (Tagged t : l) m.merge(t.type(), 1, Integer::sum);
        Map<String, Integer> out = new LinkedHashMap<>();
        m.forEach((k, v) -> out.put(k.name(), v));
        return out;
    }

    private static Map<String, Integer> tally(java.util.stream.Stream<String> s) {
        Map<String, Integer> m = new HashMap<>();
        s.filter(x -> x != null && !x.isBlank()).forEach(x -> m.merge(x, 1, Integer::sum));
        Map<String, Integer> out = new LinkedHashMap<>();
        m.entrySet().stream().sorted(Map.Entry.<String, Integer>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey())).forEach(e -> out.put(e.getKey(), e.getValue()));
        return out;
    }

    @Transactional(readOnly = true)
    public World world(Filter f) {
        Snapshot s = snapshot();
        return f.none() ? s.world() : count(pick(s, f, null));
    }

    @Transactional(readOnly = true)
    public Country country(String code, Filter f) {
        Snapshot s = snapshot();
        List<Tagged> l = pick(s, f, code);
        if (l.isEmpty()) throw ApiException.notFound("이 나라의 레시피");
        List<Pin> pins = s.world().pins();
        int rank = 1;
        for (Pin p : pins) { if (p.code().equalsIgnoreCase(code)) break; rank++; }
        List<Tagged> ko = l.stream().filter(t -> !t.r().untranslated()).toList();
        // 물 · 소금처럼 어디에나 있는 것은 그 나라 이야기가 되지 않아 뺀다
        Map<String, Integer> ing = tally(ko.stream().flatMap(t -> Arrays.stream(t.r().ingredientNames().split("[|,]")).map(WorldMapService::plain).distinct()).filter(x -> !COMMON.contains(x)));
        var timed = l.stream().filter(t -> t.r().totalMinutes() > 0).sorted(Comparator.comparingInt((Tagged t) -> t.r().totalMinutes()).thenComparing(t -> t.r().id())).toList();
        var minutes = timed.stream().mapToInt(t -> t.r().totalMinutes()).toArray();
        var kcal = l.stream().filter(t -> t.r().kcalPerServing() != null && t.r().kcalPerServing() > 0).mapToInt(t -> t.r().kcalPerServing()).toArray();
        Map<String, Integer> regions = tally(l.stream().map(t -> t.r().region()));
        List<Long> best = l.stream().sorted(BEST).limit(6).map(t -> t.r().id()).toList();
        List<Recipe> loaded = index.load(recipes, best);
        Set<Long> here = new java.util.HashSet<>(l.stream().map(t -> t.r().id()).toList());
        Tagged fast = timed.stream().filter(t -> !t.r().untranslated()).findFirst().orElse(null), slow = timed.reversed().stream().filter(t -> !t.r().untranslated()).findFirst().orElse(null);
        return new Country(code.toUpperCase(Locale.ROOT), l.size(), rank, pins.size(), (int) l.stream().filter(t -> t.r().hasCover() > 0).count(), (int) l.stream().filter(t -> t.r().stepPhotos()).count(),
                l.size() - ko.size(), median(minutes), median(kcal), (int) timed.stream().filter(t -> t.r().totalMinutes() <= 30).count(), types(l),
                tally(l.stream().map(t -> t.r().difficulty())), tally(l.stream().map(t -> t.r().cookingMethod()).filter(m -> !"OTHER".equals(m))),
                named(ing, 12), named(regions, 60), books.count(here).stream().map(b -> new Book(b.book().code(), b.book().title(), b.book().year(), b.book().about(), b.count())).toList(),
                loaded.stream().map(r -> mapper.card(r, List.of())).toList(), dish(fast), dish(slow == fast ? null : slow));
    }

    private Dish dish(Tagged t) { return t == null ? null : recipes.findById(t.r().id()).map(r -> new Dish(r.getId(), r.getSlug(), r.getTitle())).orElse(null); }

    private static final Set<String> COMMON = Set.of("물", "소금", "후추", "설탕", "기름", "식용유", "뜨거운 물", "찬물", "따뜻한 물", "얼음", "후춧가루", "흑후추", "통후추", "끓는 물", "꽃소금", "굵은소금");
    private static String plain(String s) { return s.replaceAll("\\([^)]*\\)", " ").replaceAll("\\s+", " ").strip(); }
    private static List<Named> named(Map<String, Integer> m, int n) { return m.entrySet().stream().limit(n).map(e -> new Named(e.getKey(), e.getValue())).toList(); }
    /** 아주 긴 발효 음식 하나가 평균을 흔들지 않게 가운데 값을 쓴다 */
    private static Integer median(int[] v) { if (v.length == 0) return null; Arrays.sort(v); return v[v.length / 2]; }

    @Transactional(readOnly = true)
    public PageResult<RecipeDtos.RecipeCard> recipes(String code, String region, Filter f, int page, int size) {
        int n = Math.clamp(size, 1, 48);
        List<Long> ids = pick(snapshot(), f, code).stream().filter(t -> region == null || region.isBlank() || region.equals(t.r().region())).sorted(BEST).map(t -> t.r().id()).toList();
        int from = (int) Math.min((long) Math.max(0, page) * n, ids.size());
        var items = index.load(recipes, ids.subList(from, Math.min(from + n, ids.size()))).stream().map(r -> mapper.card(r, List.of())).toList();
        return new PageResult<>(items, Math.max(0, page), n, ids.size());
    }
}
