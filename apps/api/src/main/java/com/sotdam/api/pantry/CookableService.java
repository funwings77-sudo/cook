package com.sotdam.api.pantry;

import com.sotdam.api.ai.RulesEngine;
import com.sotdam.api.brew.InventoryItem;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.DiscoveryDtos.Substitute;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.kitchen.FoodFacts;
import com.sotdam.api.pantry.PantryDtos.*;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * v5 "지금 만들 수 있는 요리": 내 재료(입력 + 저장된 냉장고 + 재고)와 공개 레시피를 재료 한 줄씩 맞춰 본다.
 * 줄마다: 같은 재료(EXACT) → 다른 이름(ALIAS) → 같은 종류(GROUP) → 대체 재료(SUBSTITUTE) → 기본 양념(STAPLE) → 없음(MISSING).
 * 점수·묶음 규칙은 packages/shared/src/v5.ts 주석과 같다. 레시피 재료 정보는 미리 정리해 메모리에 두고(레시피·사전이 바뀌면 다시), 카드는 내보낼 것만 만든다.
 */
@Service
public class CookableService {
    static final Map<String, Double> WEIGHTS = Map.of("MAIN", 5.0, "SUB", 3.0, "SEASONING", 1.0, "GARNISH", 0.5, "OPTIONAL", 0.0);
    static final Map<String, Double> MATCH = Map.of("HAVE", 1.0, "STAPLE", 1.0, "SUBSTITUTE", 0.7, "MISSING", 0.0);
    static final long SNAPSHOT_TTL_MS = 60_000;

    // ───────── 미리 정리한 레시피 ─────────
    record Part(String name, String norm, String slug, String family) {}

    record SubCand(String name, String ratio, String note, List<Part> parts) {}

    record Line(String name, String norm, String slug, String family, String role, double grams, String amountText,
                IngredientInfo info, List<SubCand> subs) {}

    record Prepared(Recipe r, List<Line> lines) {}

    private record Snapshot(long count, Instant maxUpdated, long dictVersion, long at, List<Prepared> list) {}

    // ───────── 내 재료 ─────────
    record Item(String name, String norm, String slug, String family, String zone, Double qty, String unit, LocalDate bestBefore) {}

    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final IngredientService dict;
    private final PantryRecognizer recognizer;
    private final PantryEntryService entries;
    private final InventoryItem.Repo inventory;
    private final EntityManager em;
    private volatile Snapshot snapshot;

    public CookableService(RecipeRepository recipes, RecipeMapper mapper, UserRepository users, IngredientService dict, PantryRecognizer recognizer,
                           PantryEntryService entries, InventoryItem.Repo inventory, EntityManager em) {
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
        this.dict = dict;
        this.recognizer = recognizer;
        this.entries = entries;
        this.inventory = inventory;
        this.em = em;
    }

    // ───────── 레시피 정리(캐시) ─────────

    private List<Prepared> prepared() {
        Object[] sig = (Object[]) em.createQuery("select count(r), max(r.updatedAt) from Recipe r").getSingleResult();
        long count = ((Number) sig[0]).longValue();
        Instant max = (Instant) sig[1];
        long v = dict.version();
        long now = System.currentTimeMillis();
        Snapshot s = snapshot;
        if (s != null && s.count() == count && Objects.equals(s.maxUpdated(), max) && s.dictVersion() == v && now - s.at() < SNAPSHOT_TTL_MS) return s.list();
        List<Prepared> list = new ArrayList<>();
        for (Recipe r : recipes.findByStatusAndTextLanguageIsNull("PUBLISHED")) list.add(prepare(r));
        snapshot = new Snapshot(count, max, v, now, List.copyOf(list));
        return list;
    }

    /** 사전·레시피가 바뀐 즉시 다시 정리하고 싶을 때(테스트·마스터 편집) */
    public void invalidate() { snapshot = null; }

    Prepared prepare(Recipe r) {
        List<RecipeDtos.Ingredient> ings = r.getIngredients() == null ? List.of() : r.getIngredients();
        List<RecipeDtos.Ingredient> linked = new ArrayList<>(ings.size());
        for (RecipeDtos.Ingredient i : ings) {
            String slug = i.ingredientSlug() != null && dict.find(i.ingredientSlug()).isPresent() ? i.ingredientSlug() : dict.matchSlug(i.name());
            linked.add(Objects.equals(slug, i.ingredientSlug()) ? i : i.withSlug(slug));
        }
        List<String> roles = CookRules.decode(r.getIngredientRoles());
        if (roles.size() != linked.size()) roles = CookRules.inferRoles(linked, s -> dict.find(s).orElse(null));
        List<Line> lines = new ArrayList<>(linked.size());
        for (int k = 0; k < linked.size(); k++) {
            RecipeDtos.Ingredient i = linked.get(k);
            IngredientInfo info = i.ingredientSlug() == null ? null : dict.find(i.ingredientSlug()).orElse(null);
            String norm = PantryRecognizer.clean(i.name());
            lines.add(new Line(i.name(), norm, i.ingredientSlug(), CookRules.family(i.ingredientSlug(), norm), roles.get(k),
                    CookRules.gramsOf(i, info), i.household(), info, substitutes(i.name(), info)));
        }
        return new Prepared(r, List.copyOf(lines));
    }

    private List<SubCand> substitutes(String name, IngredientInfo info) {
        List<SubCand> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (info != null && info.substitutes() != null) for (Substitute s : info.substitutes()) {
            if (s == null || s.name() == null) continue;
            List<Part> parts = s.slug() != null && !s.name().contains("+") ? List.of(part(s.name(), s.slug())) : parts(s.name());
            if (seen.add(IngredientService.norm(s.name()))) out.add(new SubCand(s.name(), nz(s.ratio()), nz(s.note()), parts));
        }
        for (RulesEngine.Sub s : RulesEngine.substitutes(name)) {
            if (seen.add(IngredientService.norm(s.name()))) out.add(new SubCand(s.name(), nz(s.ratio()), nz(s.note()), parts(s.name())));
        }
        return List.copyOf(out);
    }

    private List<Part> parts(String name) {
        List<Part> out = new ArrayList<>();
        for (String p : name.split("\\+")) if (!p.isBlank()) out.add(part(p.trim(), dict.matchSlug(p)));
        return out;
    }

    private Part part(String name, String slug) {
        String norm = PantryRecognizer.clean(name);
        return new Part(name, norm, slug, CookRules.family(slug, norm));
    }

    private static String nz(String s) { return s == null ? "" : s; }

    // ───────── 분석 ─────────

    private record Have(Map<String, Item> bySlug, Map<String, Item> byNorm, Map<String, Item> byFamily, List<Item> unknown) {}

    private record Opts(boolean assumeBasics, boolean allowSubs, int maxMissing, Integer servings, Set<String> allergenFree, LocalDate today) {}

    private record Eval(Prepared p, String tier, int score, double mainCoverage, Counts counts, List<IngredientMatch> matches,
                        Integer missingCost, List<String> usesExpiring, String reason, List<Line> missingLines, List<Integer> missingPrices,
                        ReasonParts reasonParts) {}

    @Transactional(readOnly = true)
    public CookableResult analyze(Long viewerId, CookableQuery in) {
        CookableQuery q = in == null ? new CookableQuery(null, null, null, null, null, null, null, null, null, null, null, null, null, null) : in;
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        boolean adult = viewer != null && viewer.isAdultVerified();
        if (q.items() != null && q.items().size() > 200) throw ApiException.invalid("재료는 한 번에 200개까지 넣을 수 있어요");
        int maxMissing = q.maxMissing() == null ? 2 : Math.max(0, Math.min(5, q.maxMissing()));
        int limit = q.limit() == null ? 20 : Math.max(1, Math.min(50, q.limit()));
        Integer servings = q.servings() == null || q.servings() <= 0 ? null : Math.min(q.servings(), 100);
        Set<String> allergenFree = new HashSet<>(clean(q.allergenFree()));
        Opts o = new Opts(!Boolean.FALSE.equals(q.assumeBasics()), !Boolean.FALSE.equals(q.allowSubstitutes()), maxMissing, servings, allergenFree, Months.today());

        // 1. 내 재료 모으기(입력 → 저장된 냉장고 → 재고, 같은 이름은 앞의 것)
        List<Item> items = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        List<PantryRecognize> recognized = new ArrayList<>();
        List<String> unrecognized = new ArrayList<>();
        List<PantryEntry> source = new ArrayList<>();
        if (q.items() != null) q.items().stream().filter(Objects::nonNull).forEach(source::add);
        if (viewer != null && !Boolean.FALSE.equals(q.useSaved())) source.addAll(entries.entries(viewer.getId()));
        if (viewer != null && !Boolean.FALSE.equals(q.includeInventory())) for (InventoryItem iv : inventory.findByUserIdOrderByNameAsc(viewer.getId())) {
            if (iv.getQty() <= 0) continue;
            String unit = "ea".equals(iv.getUnit()) ? "개" : iv.getUnit();
            source.add(new PantryEntry(iv.getName(), iv.getIngredientSlug(), null, iv.getQty(), unit,
                    iv.getBestBefore() == null ? null : iv.getBestBefore().toString()));
        }
        for (PantryEntry e : source) {
            if (e.name() == null || e.name().isBlank() || e.name().length() > 80) continue;
            String name = e.name().trim();
            PantryRecognize r;
            IngredientInfo picked = e.slug() == null ? null : dict.find(e.slug().trim()).orElse(null);
            if (picked != null) r = new PantryRecognize(name, picked.slug(), picked.name(), PantryRecognizer.zoneOf(picked, name.contains("냉동")), 1.0, List.of());
            else r = recognizer.recognize(name);
            String slug = r.confidence() >= 0.6 ? r.slug() : null;
            String norm = PantryRecognizer.clean(name);
            if (!seen.add(slug != null ? "s:" + slug : "n:" + norm)) continue;
            if (slug != null || !r.candidates().isEmpty()) recognized.add(r);
            if (slug == null) unrecognized.add(name);
            String zone = e.zone() != null && PantryDtos.ZONES.contains(e.zone()) ? e.zone() : r.zone();
            LocalDate bb = null;
            try { if (e.bestBefore() != null && !e.bestBefore().isBlank()) bb = LocalDate.parse(e.bestBefore().trim()); } catch (RuntimeException ignored) {}
            String unit = e.unit() != null && PantryDtos.UNITS.contains(e.unit()) ? e.unit() : null;
            items.add(new Item(name, norm, slug, CookRules.family(slug, norm), zone, e.qty(), unit, bb));
        }
        Have have = index(items);

        // 2. 레시피 거르기
        List<String> exclude = new ArrayList<>(clean(q.exclude()));
        if (viewer != null && viewer.getAvoidIngredients() != null) exclude.addAll(viewer.getAvoidIngredients());
        List<Part> excl = exclude.stream().map(x -> part(x, dict.matchSlug(x))).filter(p -> !p.norm().isEmpty()).toList();
        List<String> diets = clean(q.diets());
        String category = q.category() == null || q.category().isBlank() ? null : q.category().trim().toUpperCase(Locale.ROOT);
        String country = q.country() == null || q.country().isBlank() ? null : q.country().trim().toUpperCase(Locale.ROOT);
        String course = q.course() == null || q.course().isBlank() ? null : q.course().trim().toUpperCase(Locale.ROOT);
        String method = q.cookingMethod() == null || q.cookingMethod().isBlank() ? null : q.cookingMethod().trim().toUpperCase(Locale.ROOT);
        String srcFilter = q.source() == null || q.source().isBlank() ? null : q.source().trim().toUpperCase(Locale.ROOT);

        List<Eval> ready = new ArrayList<>(), almost = new ArrayList<>(), shopping = new ArrayList<>();
        int analyzed = 0;
        for (Prepared p : prepared()) {
            Recipe r = p.r();
            if (!"PUBLISHED".equals(r.getStatus())) continue;
            if (r.isAdultOnly() && !adult && (viewer == null || !viewer.getId().equals(r.getCreatorId()))) continue;
            if (q.maxMinutes() != null && r.getTotalMinutes() > q.maxMinutes()) continue;
            if (category != null && !category.equals(r.getCategory())) continue;
            if (country != null && !country.equalsIgnoreCase(r.getCountry())) continue;
            if (course != null && !course.equals(r.getCourse())) continue;
            if (method != null && !method.equals(r.getCookingMethod())) continue;
            if ("PUBLIC".equals(srcFilter) && !r.isPublicSource()) continue;
            if ("CREATOR".equals(srcFilter) && r.isPublicSource()) continue;
            if (!diets.isEmpty() && !r.dietList().containsAll(diets)) continue;
            if (!allergenFree.isEmpty() && r.allergenList().stream().anyMatch(allergenFree::contains)) continue;
            if (excluded(p, excl)) continue;
            analyzed++;
            Eval ev = evaluate(p, have, o);
            if (ev == null) continue;
            switch (ev.tier()) {
                case "READY" -> ready.add(ev);
                case "ALMOST" -> almost.add(ev);
                default -> shopping.add(ev);
            }
        }
        Comparator<Eval> order = Comparator.comparingInt(Eval::score).reversed()
                .thenComparing(e -> -e.usesExpiring().size())
                .thenComparingInt(e -> e.p().r().getTotalMinutes())
                .thenComparing(e -> e.p().r().getId());
        ready.sort(order); almost.sort(order); shopping.sort(order);

        // 3. 이것만 사면: 빠진 재료가 딱 하나인 요리를 그 재료로 묶는다
        record Buy(String name, String slug, List<Long> ids, List<Integer> prices) {}
        Map<String, Buy> buys = new LinkedHashMap<>();
        for (Eval e : almost) {
            if (e.missingLines().size() != 1) continue;
            Line l = e.missingLines().get(0);
            String key = l.slug() != null ? "s:" + l.slug() : "n:" + l.norm();
            Buy b = buys.computeIfAbsent(key, x -> new Buy(l.info() != null ? l.info().name() : l.name(), l.slug(), new ArrayList<>(), new ArrayList<>()));
            b.ids().add(e.p().r().getId());
            if (e.missingPrices().get(0) != null) b.prices().add(e.missingPrices().get(0));
        }
        List<BestBuy> bestBuys = buys.values().stream()
                .sorted(Comparator.comparingInt((Buy b) -> b.ids().size()).reversed()
                        .thenComparing(b -> b.prices().isEmpty() ? Integer.MAX_VALUE : Collections.min(b.prices())))
                .limit(5)
                .map(b -> new BestBuy(b.name(), b.slug(), b.ids().size(), List.copyOf(b.ids()), b.prices().isEmpty() ? null : Collections.min(b.prices())))
                .toList();

        Map<Long, RecipeDtos.CreatorSummary> creators = new HashMap<>();
        return new CookableResult(recognized, unrecognized, out(ready, limit, creators, servings), out(almost, limit, creators, servings),
                out(shopping, limit, creators, servings), bestBuys, analyzed, o.assumeBasics() ? PantryDtos.BASIC_SEASONINGS : List.of());
    }

    private static List<String> clean(List<String> l) {
        return l == null ? List.of() : l.stream().filter(Objects::nonNull).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    private static boolean excluded(Prepared p, List<Part> excl) {
        for (Part x : excl)
            for (Line l : p.lines()) {
                if (x.slug() != null && x.slug().equals(l.slug())) return true;
                if (l.norm().equals(x.norm()) || (x.norm().length() >= 2 && l.norm().contains(x.norm()))) return true;
            }
        return false;
    }

    private Have index(List<Item> items) {
        Map<String, Item> bySlug = new HashMap<>(), byNorm = new HashMap<>(), byFamily = new HashMap<>();
        List<Item> unknown = new ArrayList<>();
        for (Item i : items) {
            if (i.slug() != null) bySlug.putIfAbsent(i.slug(), i);
            if (!i.norm().isEmpty()) byNorm.putIfAbsent(i.norm(), i);
            if (i.family() != null) byFamily.putIfAbsent(i.family(), i);
            if (i.slug() == null && i.norm().length() >= 2) unknown.add(i);
        }
        return new Have(bySlug, byNorm, byFamily, unknown);
    }

    private Set<String> allergens(String slug) {
        if (slug == null) return Set.of();
        return dict.find(slug).map(i -> i.allergens() == null ? Set.<String>of() : Set.copyOf(i.allergens())).orElse(Set.of());
    }

    /** 레시피 하나 평가. 묶음에 못 들면 null */
    Eval evaluate(Prepared p, Have have, Opts o) {
        Recipe r = p.r();
        int recipeServings = Math.max(1, r.getServings());
        double scale = o.servings() == null ? 1.0 : o.servings() / (double) recipeServings;
        List<IngredientMatch> matches = new ArrayList<>();
        List<Line> missingLines = new ArrayList<>();
        List<Integer> missingPrices = new ArrayList<>();
        List<String> expiring = new ArrayList<>();
        List<String[]> subsUsed = new ArrayList<>();
        List<String> short_ = new ArrayList<>();
        int nHave = 0, nSub = 0, nStaple = 0, nMissing = 0, total = 0, mainTotal = 0, mainCovered = 0, owned = 0;
        double wSum = 0, wGot = 0;
        Integer missingCost = null;
        for (Line l : p.lines()) {
            String status, via = null, matchedWith = null;
            SubstituteView sub = null;
            Boolean enough = null, exp = null;
            Integer price = null;
            Item item = null;
            if (l.slug() != null && have.bySlug().containsKey(l.slug())) {
                item = have.bySlug().get(l.slug());
                String canon = l.info() == null ? l.norm() : IngredientService.norm(l.info().name());
                via = item.norm().equals(l.norm()) || (item.norm().equals(canon) && l.norm().equals(canon)) ? "EXACT" : "ALIAS";
            } else if (!l.norm().isEmpty() && have.byNorm().containsKey(l.norm())) {
                item = have.byNorm().get(l.norm());
                via = "EXACT";
            } else if (l.slug() == null && (item = looseName(l, have)) != null) {
                via = "ALIAS";
            } else if (l.family() != null && have.byFamily().containsKey(l.family())
                    && allergens(l.slug()).equals(allergens(have.byFamily().get(l.family()).slug()))) {
                item = have.byFamily().get(l.family());
                via = "GROUP";
            }
            if (item != null) {
                status = "HAVE";
                matchedWith = item.name();
                exp = item.bestBefore() != null && !item.bestBefore().isAfter(o.today().plusDays(3));
                if (exp && !expiring.contains(item.name())) expiring.add(item.name());
                if (item.qty() != null && item.unit() != null && l.grams() > 0) {
                    IngredientInfo info = item.slug() != null ? dict.find(item.slug()).orElse(l.info()) : l.info();
                    Double g = CookRules.userGrams(item.qty(), item.unit(), info);
                    if (g != null) enough = g >= l.grams() * scale * 0.95;
                }
            } else {
                SubCand sc = o.allowSubs() ? substituteFor(l, have, o) : null;
                if (sc != null) {
                    status = "SUBSTITUTE";
                    via = "SUBSTITUTE";
                    List<String> names = new ArrayList<>();
                    for (Part pt : sc.parts()) {
                        Item it = find(pt, have);
                        names.add(it != null ? it.name() : pt.name());
                        if (it != null && it.bestBefore() != null && !it.bestBefore().isAfter(o.today().plusDays(3))) {
                            exp = true;
                            if (!expiring.contains(it.name())) expiring.add(it.name());
                        }
                    }
                    matchedWith = String.join(" + ", names);
                    sub = new SubstituteView(sc.name(), sc.ratio(), sc.note());
                    if (!"OPTIONAL".equals(l.role())) subsUsed.add(new String[]{l.name(), sc.name()});
                } else if (o.assumeBasics() && basic(l)) {
                    status = "STAPLE";
                    via = "STAPLE";
                } else {
                    status = "MISSING";
                    price = price(l, scale);
                }
            }
            matches.add(new IngredientMatch(l.name(), blankToNull(l.amountText()), l.role(), status, via, matchedWith, sub,
                    enough, "MISSING".equals(status) ? null : Boolean.TRUE.equals(exp), price));
            if ("OPTIONAL".equals(l.role())) continue; // 선택 재료는 점수·개수·묶음에 넣지 않는다
            total++;
            switch (status) {
                case "HAVE" -> { nHave++; owned++; }
                case "SUBSTITUTE" -> { nSub++; owned++; }
                case "STAPLE" -> nStaple++;
                default -> {
                    nMissing++;
                    missingLines.add(l);
                    missingPrices.add(price);
                    if (price != null) missingCost = (missingCost == null ? 0 : missingCost) + price;
                }
            }
            if (Boolean.FALSE.equals(enough)) short_.add(l.name());
            double w = WEIGHTS.getOrDefault(l.role(), 3.0);
            double m = MATCH.get(status) * (Boolean.FALSE.equals(enough) ? 0.5 : 1.0);
            wSum += w;
            wGot += w * m;
            if ("MAIN".equals(l.role())) {
                mainTotal++;
                if (!"MISSING".equals(status)) mainCovered++;
            }
        }
        if (owned == 0) return null; // 내 재료를 하나도 안 쓰는 요리는 보여 주지 않는다
        double coverage = mainTotal > 0 ? mainCovered / (double) mainTotal : (total == 0 ? 1.0 : (total - nMissing) / (double) total);
        String tier;
        if (nMissing == 0) tier = "READY";
        else if (mainCovered == mainTotal && nMissing <= o.maxMissing()) tier = "ALMOST";
        else if (coverage >= 0.5) tier = "SHOPPING";
        else return null;
        int score = (int) Math.round(wSum == 0 ? 100 : 100 * wGot / wSum);
        if (!expiring.isEmpty()) score = Math.min(100, score + 5);
        coverage = Math.round(coverage * 100) / 100.0;
        String reason = reason(tier, missingLines, subsUsed, expiring, short_, mainTotal, mainCovered, p.lines());
        return new Eval(p, tier, score, coverage, new Counts(nHave, nSub, nStaple, nMissing, total), matches, missingCost,
                List.copyOf(expiring), reason, missingLines, missingPrices,
                reasonParts(tier, missingLines, subsUsed, expiring, short_, mainTotal, mainCovered));
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s; }

    private static Item looseName(Line l, Have have) {
        for (Item i : have.unknown())
            if (l.norm().contains(i.norm()) && i.norm().length() * 2 >= l.norm().length()) return i;
        return null;
    }

    private static boolean basic(Line l) {
        if (l.slug() != null) return CookRules.BASIC_SLUGS.contains(l.slug()) || "sea-salt".equals(l.slug());
        return (l.family() != null && CookRules.BASIC_FAMILIES.contains(l.family())) || CookRules.BASIC_NORMS.contains(l.norm());
    }

    private Item find(Part pt, Have have) {
        if (pt.slug() != null && have.bySlug().containsKey(pt.slug())) return have.bySlug().get(pt.slug());
        if (!pt.norm().isEmpty() && have.byNorm().containsKey(pt.norm())) return have.byNorm().get(pt.norm());
        if (pt.family() != null && have.byFamily().containsKey(pt.family())
                && allergens(pt.slug()).equals(allergens(have.byFamily().get(pt.family()).slug()))) return have.byFamily().get(pt.family());
        return null;
    }

    /** 대체 재료: 모든 부분이 내 재료에 있어야 한다(기본 양념은 다른 부분이 내 재료일 때만 채워 준다). 피하는 알레르기는 쓰지 않는다. */
    private SubCand substituteFor(Line l, Have have, Opts o) {
        for (SubCand sc : l.subs()) {
            if (sc.parts().isEmpty()) continue;
            boolean ok = true, any = false;
            for (Part pt : sc.parts()) {
                if (!o.allergenFree().isEmpty() && allergens(pt.slug()).stream().anyMatch(o.allergenFree()::contains)) { ok = false; break; }
                if (pt.slug() != null && pt.slug().equals(l.slug())) { ok = false; break; }
                if (find(pt, have) != null) { any = true; continue; }
                boolean basic = o.assumeBasics() && (pt.slug() != null ? CookRules.BASIC_SLUGS.contains(pt.slug())
                        : CookRules.BASIC_NORMS.contains(pt.norm()));
                if (!basic) { ok = false; break; }
            }
            if (ok && any) return sc;
        }
        return null;
    }

    private static Integer price(Line l, double scale) {
        if (l.grams() <= 0) return null;
        double g = l.grams() * scale;
        if (l.info() != null && l.info().pricePer100gKrw() != null) {
            if (l.info().pricePer100gKrw() == 0) return null;
            return (int) Math.max(10, Math.round(l.info().pricePer100gKrw() * g / 100.0 / 10.0) * 10);
        }
        Long est = FoodFacts.estPrice(l.name(), g);
        return est == null ? null : est.intValue();
    }

    // ───────── 쉬운 말 한 줄 ─────────

    static boolean batchim(String w) {
        if (w == null || w.isEmpty()) return false;
        char c = w.charAt(w.length() - 1);
        if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 != 0;
        if (Character.isDigit(c)) return "013678".indexOf(c) >= 0;
        return false;
    }

    static String josa(String w, String withB, String withoutB) { return w + (batchim(w) ? withB : withoutB); }

    private static String withAmount(Line l) {
        String a = amountOf(l);
        return a.isEmpty() ? l.name() : l.name() + " " + a;
    }

    /** 문장에 넣을 만한 양(모호한 말이면 "") */
    private static String amountOf(Line l) {
        String a = l.amountText() == null ? "" : l.amountText().trim();
        if (a.isEmpty() || a.contains("적당") || a.contains("약간") || a.contains("조금") || a.contains("꼬집") || a.contains("취향")) return "";
        return a;
    }

    /** reason()과 같은 판단을 문장 대신 재료로 돌려준다(다른 언어 화면용) */
    static ReasonParts reasonParts(String tier, List<Line> missing, List<String[]> subs, List<String> expiring, List<String> shortOf,
                                   int mainTotal, int mainCovered) {
        String code;
        List<Line> shown;
        switch (tier) {
            case "READY" -> { code = subs.isEmpty() ? "READY" : "READY_SUBS"; shown = List.of(); }
            case "ALMOST" -> { code = "ALMOST"; shown = missing; }
            default -> {
                code = "SHOPPING";
                List<Line> mains = missing.stream().filter(l -> "MAIN".equals(l.role())).toList();
                shown = mains.isEmpty() ? missing : mains;
            }
        }
        String[] s = subs.isEmpty() ? null : subs.get(0);
        return new ReasonParts(code, shown.stream().map(Line::name).toList(), shown.stream().map(CookableService::amountOf).toList(),
                missing.size(), mainTotal, mainCovered, s == null ? null : s[0], s == null ? null : s[1], Math.max(0, subs.size() - 1),
                shortOf.isEmpty() ? null : shortOf.get(0), List.copyOf(expiring));
    }

    static String reason(String tier, List<Line> missing, List<String[]> subs, List<String> expiring, List<String> shortOf,
                         int mainTotal, int mainCovered, List<Line> lines) {
        StringBuilder b = new StringBuilder();
        switch (tier) {
            case "READY" -> b.append(subs.isEmpty() ? "가진 재료로 바로 만들 수 있어요." : "주재료가 모두 있어요.");
            case "ALMOST" -> {
                if (missing.size() == 1) b.append(withAmount(missing.get(0))).append("만 사면 만들 수 있어요.");
                else if (missing.size() == 2) b.append(josa(withAmount(missing.get(0)), "과", "와")).append(" ").append(withAmount(missing.get(1)))
                        .append("만 사면 만들 수 있어요.");
                else b.append(missing.get(0).name()).append(", ").append(missing.get(1).name()).append(" 등 ").append(missing.size())
                        .append("가지만 사면 만들 수 있어요.");
            }
            default -> {
                List<String> mains = missing.stream().filter(l -> "MAIN".equals(l.role())).map(Line::name).toList();
                List<String> names = mains.isEmpty() ? missing.stream().map(Line::name).toList() : mains;
                b.append("주재료 ").append(mainTotal).append("가지 중 ").append(mainCovered).append("가지가 있어요. ");
                if (names.size() <= 2) b.append(josa(String.join("·", names), "을", "를")).append(" 사면 만들 수 있어요.");
                else b.append(names.get(0)).append("·").append(names.get(1)).append(" 등 ").append(missing.size()).append("가지를 더 사야 해요.");
            }
        }
        if (!subs.isEmpty()) {
            String[] s = subs.get(0);
            b.append(" ").append(s[0]).append(" 대신 ").append(josa(s[1], "을", "를")).append(" 쓰면 돼요.");
            if (subs.size() > 1) b.append(" 바꿔 쓸 재료가 ").append(subs.size() - 1).append("가지 더 있어요.");
        }
        if (!shortOf.isEmpty()) b.append(" ").append(josa(shortOf.get(0), "은", "는")).append(" 양이 조금 모자라요.");
        if (!expiring.isEmpty()) b.append(" 기한이 가까운 ").append(josa(String.join("·", expiring), "을", "를")).append(" 먼저 쓸 수 있어요.");
        return b.toString().trim();
    }

    // ───────── 카드 ─────────

    private List<CookableRecipe> out(List<Eval> list, int limit, Map<Long, RecipeDtos.CreatorSummary> creators, Integer servings) {
        List<CookableRecipe> out = new ArrayList<>();
        for (Eval e : list) {
            if (out.size() >= limit) break;
            out.add(new CookableRecipe(card(e, creators, servings), e.tier(), e.score(), e.mainCoverage(), e.counts(), e.matches(),
                    e.missingCost(), e.usesExpiring(), e.reason(), e.reasonParts()));
        }
        return out;
    }

    private RecipeDtos.RecipeCard card(Eval e, Map<Long, RecipeDtos.CreatorSummary> creators, Integer people) {
        Recipe r = e.p().r();
        RecipeDtos.CreatorSummary c = creators.computeIfAbsent(r.getCreatorId(), mapper::creator);
        Integer total = people != null && r.getCostPerServingKrw() != null ? r.getCostPerServingKrw() * people : null;
        int have = e.counts().have() + e.counts().substitute() + e.counts().staple();
        return new RecipeDtos.RecipeCard(r.getId(), r.getSlug(), r.getTitle(), r.getCountry(), r.getCategory(), r.getDifficulty(),
                r.getTotalMinutes(), r.getCoverUrl(), r.getAccessType(), r.getPriceKrw(), r.isVerified(), r.isAdultOnly(), r.rating(),
                c, have, r.getIngredients().size(), r.getStatus(), r.getCostPerServingKrw(), r.allergenList(), r.dietList(), r.getCourse(), total,
                r.getRegion(), RecipeDtos.SponsorLabel.of(r), r.flavorList(),
                RecipeDtos.RecipeSource.of(r), r.getOfficialKcal(), r.getCookingMethod(), r.themeList());
    }
}
