package com.sotdam.api.oldbook;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeIndex;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.recipe.RecipeService;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 요리책 시간 여행: 저작권이 끝난 옛 요리책(oldbook/books.json)별로 이미 실린 공개 레시피를 모은다. 책은 출처 글로 알아본다 */
@Service
public class OldBookService {
    record Def(String code, String title, String author, int year, Boolean about, String country, String match, String measures, List<String> units) {}
    /** about = 정확한 출간 해를 몰라 세기만 밝힌다 · original = 번역하지 않은 원문만 있다 */
    public record Book(String code, String title, String author, int year, boolean about, String country, int count, boolean original, String coverUrl, List<String> units) {}
    public record Today(Book book, RecipeDtos.RecipeCard recipe, List<OldMeasures.Pair> measures) {}
    public record Shelf(int total, List<Book> books, Today today) {}
    public record Opened(Book book, RecipeService.PageResult<RecipeDtos.RecipeCard> recipes) {}
    public record Measures(Book book, List<OldMeasures.Pair> measures) {}
    public record Count(Book book, int count) {}
    private record Entry(long id, boolean cover, boolean original) {}
    private record Snapshot(List<?> rows, LinkedHashMap<String, List<Entry>> ids, Map<String, Book> books) {}
    private record Picked(LocalDate day, String book, long recipe) {}

    private final List<Def> defs;
    private final EntityManager em;
    private final RecipeRepository recipes;
    private final RecipeIndex index;
    private final RecipeMapper mapper;
    private volatile Snapshot snap;
    private volatile Picked picked;

    public OldBookService(EntityManager em, RecipeRepository recipes, RecipeIndex index, RecipeMapper mapper) throws IOException {
        this.em = em; this.recipes = recipes; this.index = index; this.mapper = mapper;
        this.defs = List.of(com.sotdam.api.common.Json.MAPPER
                .readValue(new ClassPathResource("oldbook/books.json").getContentAsString(StandardCharsets.UTF_8), Def[].class));
    }

    private Def def(Recipe r) {
        String a = r.getSourceKind() == null ? null : r.getSourceAttribution();
        String s = a == null ? "" : r.getSourceName() + " " + a;
        return defs.stream().filter(d -> s.contains(d.match())).findFirst().orElse(null);
    }

    private synchronized Snapshot shelf0() {
        Snapshot s = snap;
        List<?> now = index.published(); // 공개 레시피가 바뀌면 새 목록이 온다 → 그때만 다시 센다
        if (s != null && s.rows() == now) return s;
        List<Object[]> rows = em.createQuery("select r.id, r.sourceName, r.sourceAttribution, r.coverUrl, r.textLanguage from Recipe r "
                + "where r.status = 'PUBLISHED' and r.adultOnly = false and r.sourceAttribution is not null order by r.id", Object[].class).getResultList();
        LinkedHashMap<String, List<Entry>> ids = new LinkedHashMap<>();
        Map<String, String> covers = new java.util.HashMap<>();
        defs.stream().sorted(Comparator.comparingInt(Def::year)).forEach(d -> ids.put(d.code(), new ArrayList<>()));
        for (Object[] o : rows) {
            String t = o[1] + " " + o[2];
            for (Def d : defs) if (t.contains(d.match())) {
                String c = (String) o[3];
                ids.get(d.code()).add(new Entry((Long) o[0], c != null && !c.isBlank(), o[4] != null));
                if (c != null && !c.isBlank()) covers.putIfAbsent(d.code(), c);
                break;
            }
        }
        ids.values().removeIf(List::isEmpty);
        ids.values().forEach(l -> l.sort(Comparator.comparing(Entry::original).thenComparing(e -> !e.cover()).thenComparing(Entry::id)));
        Map<String, Book> books = new java.util.HashMap<>();
        for (Def d : defs) {
            List<Entry> l = ids.get(d.code());
            if (l != null) books.put(d.code(), new Book(d.code(), d.title(), d.author(), d.year(), Boolean.TRUE.equals(d.about()), d.country(), l.size(), l.stream().allMatch(Entry::original), covers.get(d.code()), d.units()));
        }
        return snap = new Snapshot(now, ids, books);
    }

    /** 옛 요리책 레시피 번호 전부(지도의 '옛 요리책만') */
    @Transactional(readOnly = true)
    public java.util.Set<Long> ids() {
        java.util.Set<Long> out = new java.util.HashSet<>();
        shelf0().ids().values().forEach(l -> l.forEach(e -> out.add(e.id())));
        return out;
    }

    /** 이 레시피들이 들어 있는 책과 그 수(연도순) */
    @Transactional(readOnly = true)
    public List<Count> count(java.util.Set<Long> recipes) {
        Snapshot s = shelf0();
        return s.ids().entrySet().stream().map(e -> new Count(s.books().get(e.getKey()), (int) e.getValue().stream().filter(x -> recipes.contains(x.id())).count())).filter(c -> c.count() > 0).toList();
    }

    /** 레시피 저장 뒤 바로 다시 읽게(시험용) */
    void forget() { snap = null; picked = null; }

    @Transactional(readOnly = true)
    public Shelf shelf() {
        Snapshot s = shelf0();
        List<Book> books = s.ids().keySet().stream().map(s.books()::get).toList();
        return new Shelf(books.stream().mapToInt(Book::count).sum(), books, today(s));
    }

    /** 오늘의 옛 레시피: 번역 · 사진 · 옛 계량이 두 가지 이상 있는 것 가운데 날짜로 하나(모두에게 같다) */
    private Today today(Snapshot s) {
        LocalDate day = LocalDate.now(Months.KST);
        Picked p = picked;
        if (p == null || !p.day().equals(day) || !s.books().containsKey(p.book())) {
            List<Picked> all = new ArrayList<>();
            s.ids().forEach((code, l) -> { for (Entry e : l) if (!e.original() && e.cover()) all.add(new Picked(day, code, e.id())); });
            p = null;
            for (int i = 0; i < Math.min(40, all.size()) && p == null; i++) {
                Picked x = all.get((int) Math.floorMod(day.toEpochDay() * 7919 + i * 31L, (long) all.size()));
                Recipe r = open(x.recipe());
                if (r != null && pairs(r).size() >= 2) p = x;
            }
            if (p == null) return null;
            picked = p;
        }
        Recipe r = open(p.recipe());
        return r == null ? null : new Today(s.books().get(p.book()), mapper.card(r, List.of()), pairs(r).stream().limit(3).toList());
    }

    @Transactional(readOnly = true)
    public Opened book(String code, int page, int size) {
        Snapshot s = shelf0();
        List<Entry> l = s.ids().get(code);
        if (l == null) throw ApiException.notFound("요리책");
        int n = Math.clamp(size, 1, 48), from = (int) Math.min((long) Math.max(0, page) * n, l.size());
        List<Long> ids = l.subList(from, Math.min(from + n, l.size())).stream().map(Entry::id).toList();
        var items = index.load(recipes, ids).stream().filter(r -> "PUBLISHED".equals(r.getStatus())).map(r -> mapper.card(r, List.of())).toList();
        return new Opened(s.books().get(code), new RecipeService.PageResult<>(items, Math.max(0, page), n, l.size()));
    }

    /** 옛 요리책 레시피가 아니면 null */
    @Transactional(readOnly = true)
    public Measures measures(long id) {
        Recipe r = open(id);
        Def d = r == null ? null : def(r);
        Book b = d == null ? null : shelf0().books().get(d.code());
        return b == null ? null : new Measures(b, pairs(r));
    }

    private Recipe open(long id) { return recipes.findById(id).filter(r -> "PUBLISHED".equals(r.getStatus()) && !r.isAdultOnly()).orElse(null); }

    private List<OldMeasures.Pair> pairs(Recipe r) {
        Def d = def(r);
        if (d == null || d.measures() == null) return List.of();
        var o = r.getOriginal();
        List<String> ing = o == null || o.ingredients() == null ? List.of() : o.ingredients();
        List<String> steps = o != null ? (o.steps() == null ? List.of() : o.steps()) : r.getTextLanguage() != null ? r.getSteps().stream().map(x -> x.text()).toList() : List.of();
        return OldMeasures.read(d.measures(), r.getIngredients().stream().map(i -> new OldMeasures.Line(i.name(), i.household(), i.note())).toList(), ing, steps);
    }
}
