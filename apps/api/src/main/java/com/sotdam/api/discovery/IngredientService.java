package com.sotdam.api.discovery;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.discovery.DiscoveryDtos.AnalysisLine;
import com.sotdam.api.discovery.DiscoveryDtos.AnalyzeLine;
import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.DiscoveryDtos.Nutrition100g;
import com.sotdam.api.discovery.DiscoveryDtos.NutritionAnalysis;
import java.text.Normalizer;
import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 재료 사전: 다국어 별칭 색인, 재료 줄 → 사전 항목 매칭(가장 긴 별칭 우선), 검색, 영양·알레르기·식단·재료비 계산.
 * 사전은 수백 건 규모라 메모리에 색인을 두고, 저장할 때마다 다시 만든다.
 * 공개 메서드(search·get·match·matchSlug·analyze·compute)는 데이터 API(B3)도 쓰므로 모양을 바꾸지 않는다.
 */
@Service
public class IngredientService {
    public static final String SOURCE = "USDA FoodData Central(CC0)·식약처 식품영양성분DB 기준 근사값 · 가격은 국내 시장 평균 추정";
    public static final String ANALYSIS_SOURCE = "재료 그램으로 자동 계산한 추정치(USDA FDC·식약처 기준)";
    public static final List<String> ALLERGENS = List.of("EGG", "MILK", "BUCKWHEAT", "PEANUT", "SOY", "WHEAT", "MACKEREL", "CRAB", "SHRIMP",
            "PORK", "PEACH", "TOMATO", "SULFITE", "WALNUT", "CHICKEN", "BEEF", "SQUID", "SHELLFISH", "PINE_NUT");
    public static final List<String> DIETS = List.of("VEGAN", "VEGETARIAN", "PESCATARIAN", "GLUTEN_FREE", "DAIRY_FREE", "LOW_CARB");
    public static final List<String> GROUPS = List.of("GRAIN", "VEGETABLE", "FRUIT", "MEAT", "SEAFOOD", "DAIRY_EGG", "SOY_LEGUME", "NUT_SEED",
            "SEASONING", "OIL", "FERMENT_STARTER", "LIQUOR_BASE", "HERB_SPICE", "OTHER");
    /** 한국 기준 1컵 200ml, 큰술 15ml, 작은술 5ml(packages/shared calc.ts HOUSEHOLD_ML 과 같은 규칙) */
    public static final Map<String, Double> HOUSEHOLD_ML = Map.of("컵", 200.0, "큰술", 15.0, "작은술", 5.0, "ml", 1.0, "L", 1000.0,
            "cup", 240.0, "tbsp", 15.0, "tsp", 5.0);

    /** 분석 결과 + 재료비(원, 전체 분량 기준) + 줄별 매칭 slug(입력 순서, 못 찾으면 null) */
    public record Computed(NutritionAnalysis analysis, Integer costTotalKrw, List<String> slugs) {}

    private record Alias(String norm, String slug, boolean latin) {}

    private record Index(Map<String, IngredientInfo> bySlug, Map<String, String> exact, List<Alias> byLength, boolean loaded) {
        static final Index EMPTY = new Index(Map.of(), Map.of(), List.of(), false);
    }

    private final IngredientEntity.Repo repo;
    private volatile Index index = Index.EMPTY;
    private final java.util.concurrent.atomic.AtomicLong version = new java.util.concurrent.atomic.AtomicLong();

    public IngredientService(IngredientEntity.Repo repo) {
        this.repo = repo;
    }

    // ───────── 색인 ─────────

    @EventListener(ApplicationReadyEvent.class)
    public void onReady() { reload(); }

    @Transactional(readOnly = true)
    public synchronized void reload() {
        Map<String, IngredientInfo> bySlug = new LinkedHashMap<>();
        Map<String, String> exact = new HashMap<>();
        List<Alias> all = new ArrayList<>();
        for (IngredientEntity e : repo.findAllByOrderByNameAsc()) {
            IngredientInfo info = e.getData();
            if (info == null) continue;
            bySlug.put(info.slug(), info);
        }
        for (IngredientInfo info : bySlug.values()) {
            for (String a : allNames(info)) {
                String n = norm(a);
                if (n.isEmpty()) continue;
                if (exact.putIfAbsent(n, info.slug()) == null) all.add(new Alias(n, info.slug(), isLatin(n)));
            }
        }
        all.sort(Comparator.comparingInt((Alias a) -> a.norm().length()).reversed());
        index = new Index(Collections.unmodifiableMap(bySlug), exact, List.copyOf(all), true);
        version.incrementAndGet();
    }

    /** 색인을 다시 만들 때마다 오르는 번호(다른 서비스가 파생 색인을 다시 만들지 판단) */
    public long version() { return version.get(); }

    /** 색인이 준비됐는지(시작 직후 엔티티 콜백에서 DB를 건드리지 않으려고 확인) */
    public boolean ready() { return index.loaded() && !index.bySlug().isEmpty(); }

    private Index ix() {
        if (!index.loaded()) reload();
        return index;
    }

    public static List<String> allNames(IngredientInfo info) {
        List<String> out = new ArrayList<>();
        out.add(info.name());
        out.add(info.slug().replace('-', ' '));
        if (info.aliases() != null) info.aliases().values().forEach(l -> { if (l != null) out.addAll(l); });
        return out;
    }

    public static String norm(String s) {
        if (s == null) return "";
        String t = Normalizer.normalize(s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
        t = t.replaceAll("\\(.*?\\)", "").replaceAll("\\[.*?\\]", "");
        return t.replaceAll("[\\s·,./_\\-]+", "");
    }

    static Set<String> tokens(String s) {
        Set<String> out = new HashSet<>();
        if (s == null) return out;
        String t = Normalizer.normalize(s, Normalizer.Form.NFC).toLowerCase(Locale.ROOT).replaceAll("\\(.*?\\)", " ");
        for (String p : t.split("[\\s·,./()\\[\\]_\\-]+")) if (!p.isBlank()) out.add(p);
        return out;
    }

    static boolean isLatin(String n) { return n.matches("[\\p{IsLatin}0-9']+"); }

    // ───────── 조회 ─────────

    public List<IngredientInfo> all() { return List.copyOf(ix().bySlug().values()); }

    /** 재료 줄 이름 → 사전 slug. 정확히 같은 별칭 → 가장 긴 별칭 포함 순. 한 글자 별칭(무·배·물·꿀…)은 낱말이 같을 때만. */
    public String matchSlug(String name) {
        Index ix = ix();
        String n = norm(name);
        if (n.isEmpty()) return null;
        String s = ix.exact().get(n);
        if (s != null) return s;
        Set<String> toks = tokens(name);
        for (Alias a : ix.byLength()) {
            int min = a.latin() ? 4 : 2; // 짧은 라틴 별칭(oil·egg·ail)은 낱말이 같을 때만
            if (a.norm().length() >= min ? n.contains(a.norm()) : toks.contains(a.norm())) return a.slug();
        }
        return null;
    }

    public Optional<IngredientInfo> match(String name) {
        String slug = matchSlug(name);
        return slug == null ? Optional.empty() : Optional.ofNullable(ix().bySlug().get(slug));
    }

    /** 검색어가 어떤 재료의 별칭과 정확히 같을 때의 slug(다국어 검색 확장용 — "tofu", "豆腐" → tofu) */
    public String exactAliasSlug(String q) {
        String n = norm(q);
        return n.isEmpty() ? null : ix().exact().get(n);
    }

    public Optional<IngredientInfo> find(String slug) {
        return Optional.ofNullable(slug == null ? null : ix().bySlug().get(slug));
    }

    /** slug 또는 이름(어느 언어든)으로 찾는다. 없으면 404. */
    public IngredientInfo get(String slugOrName) {
        IngredientInfo info = ix().bySlug().get(slugOrName);
        if (info == null) info = match(slugOrName).orElse(null);
        if (info == null) throw ApiException.notFound("재료");
        return info;
    }

    public List<IngredientInfo> search(String q, int size) {
        int n = Math.min(Math.max(size, 1), 500);
        Index ix = ix();
        if (q == null || q.isBlank()) return ix.bySlug().values().stream().limit(n).toList();
        String k = norm(q);
        record Hit(IngredientInfo info, int score) {}
        List<Hit> hits = new ArrayList<>();
        for (IngredientInfo info : ix.bySlug().values()) {
            int best = 0;
            for (String a : allNames(info)) {
                String an = norm(a);
                if (an.isEmpty()) continue;
                int sc = an.equals(k) ? 100 : an.startsWith(k) ? 70 : an.contains(k) ? 40 : (k.length() >= 2 && k.contains(an) && an.length() >= 2) ? 20 : 0;
                if (a.equals(info.name()) && sc > 0) sc += 5;
                best = Math.max(best, sc);
            }
            if (best > 0) hits.add(new Hit(info, best));
        }
        return hits.stream().sorted(Comparator.comparingInt(Hit::score).reversed().thenComparing(h -> h.info().name()))
                .limit(n).map(Hit::info).toList();
    }

    // ───────── 저장(마스터 편집·시드) ─────────

    @Transactional
    public IngredientInfo save(IngredientInfo in) {
        IngredientInfo info = validate(in);
        IngredientEntity e = repo.findById(info.slug()).orElseGet(IngredientEntity::new);
        e.setSlug(info.slug());
        e.setName(info.name());
        e.setGroupCode(info.group());
        e.setAliasText(String.join("|", allNames(info).stream().map(IngredientService::norm).filter(s -> !s.isEmpty()).distinct().toList()));
        e.setData(info);
        e.setUpdatedAt(Instant.now());
        repo.save(e);
        reload();
        return info;
    }

    @Transactional
    public void saveAll(List<IngredientInfo> list) {
        for (IngredientInfo in : list) {
            IngredientInfo info = validate(in);
            IngredientEntity e = new IngredientEntity();
            e.setSlug(info.slug()); e.setName(info.name()); e.setGroupCode(info.group());
            e.setAliasText(String.join("|", allNames(info).stream().map(IngredientService::norm).filter(s -> !s.isEmpty()).distinct().toList()));
            e.setData(info);
            repo.save(e);
        }
        repo.flush();
        reload();
    }

    public long count() { return repo.count(); }

    static IngredientInfo validate(IngredientInfo in) {
        if (in == null || in.slug() == null || !in.slug().matches("[a-z0-9][a-z0-9-]{0,78}")) throw ApiException.invalid("slug는 영문 소문자·숫자·-로 적어 주세요");
        if (in.name() == null || in.name().isBlank()) throw ApiException.invalid("재료 이름을 적어 주세요");
        String group = in.group() == null ? "OTHER" : in.group();
        if (!GROUPS.contains(group)) throw ApiException.invalid("알 수 없는 재료 분류예요: " + group);
        List<String> allergens = in.allergens() == null ? List.of() : in.allergens();
        for (String a : allergens) if (!ALLERGENS.contains(a)) throw ApiException.invalid("알 수 없는 알레르기 코드예요: " + a);
        List<String> diets = in.diets() == null ? List.of() : in.diets();
        for (String d : diets) if (!DIETS.contains(d)) throw ApiException.invalid("알 수 없는 식단 코드예요: " + d);
        List<Integer> months = in.seasonMonths() == null ? List.of() : in.seasonMonths();
        for (Integer m : months) if (m == null || m < 1 || m > 12) throw ApiException.invalid("제철 달은 1~12예요");
        if (in.pricePer100gKrw() != null && in.pricePer100gKrw() < 0) throw ApiException.invalid("가격은 0원 이상이에요");
        return new IngredientInfo(in.slug(), in.name().trim(), in.aliases() == null ? Map.of() : in.aliases(), group, allergens, diets,
                in.per100g(), in.pricePer100gKrw(), in.gramsPerUnit() == null ? Map.of() : in.gramsPerUnit(), months,
                in.prep() == null ? List.of() : in.prep(), in.storage() == null ? List.of() : in.storage(),
                in.substitutes() == null ? List.of() : in.substitutes(), in.source() == null || in.source().isBlank() ? SOURCE : in.source());
    }

    // ───────── 계량 → 그램 ─────────

    private static final Pattern AMOUNT = Pattern.compile("^([0-9.+/]+)(.*)$");
    private static final Set<String> COUNT_UNITS = Set.of("개", "알", "ea", "pc", "pcs");

    static String unitOf(String raw) {
        String u = raw.trim();
        return switch (u) {
            case "숟가락", "숟갈", "큰술", "스푼", "밥숟가락", "T", "Tbsp", "tbsp", "Tb" -> "큰술";
            case "작은술", "티스푼", "찻숟가락", "t", "tsp" -> "작은술";
            case "컵" -> "컵";
            case "cup", "cups" -> "cup";
            case "ml", "mL", "㎖", "밀리리터", "cc" -> "ml";
            case "l", "L", "ℓ", "리터" -> "L";
            case "g", "그램", "gram", "grams", "㎎" -> u.equals("㎎") ? "mg" : "g";
            case "kg", "㎏", "킬로그램", "킬로" -> "kg";
            case "" -> "개";
            default -> u;
        };
    }

    /** "1과 1/2컵", "2큰술", "200g", "반 개", "한 꼬집" → 그램. 모르면 null. */
    public static Double toGrams(String household, Map<String, Double> gramsPerUnit) {
        if (household == null || household.isBlank()) return null;
        Map<String, Double> gpu = gramsPerUnit == null ? Map.of() : gramsPerUnit;
        String t = household.replaceAll("\\s+", "");
        if (t.contains("꼬집")) return 0.5;
        if (t.startsWith("조금") || t.startsWith("약간") || t.startsWith("톡톡")) return 1.0;
        t = t.replaceFirst("^한", "1").replaceFirst("^두", "2").replaceFirst("^세", "3").replaceFirst("^네", "4")
                .replace("과", "+").replace("반", "0.5");
        Matcher m = AMOUNT.matcher(t);
        if (!m.matches()) return null;
        double amount = 0;
        for (String part : m.group(1).split("\\+")) {
            if (part.isBlank()) continue;
            try {
                if (part.contains("/")) {
                    String[] ab = part.split("/");
                    double b = Double.parseDouble(ab[1]);
                    amount += b == 0 ? 0 : Double.parseDouble(ab[0]) / b;
                } else amount += Double.parseDouble(part);
            } catch (RuntimeException e) {
                return null;
            }
        }
        if (amount <= 0) return null;
        String unit = unitOf(m.group(2));
        Double g = switch (unit) {
            case "g" -> amount;
            case "kg" -> amount * 1000;
            case "mg" -> amount / 1000;
            default -> null;
        };
        if (g == null && gpu.containsKey(unit)) g = amount * gpu.get(unit);
        if (g == null && HOUSEHOLD_ML.containsKey(unit)) g = amount * HOUSEHOLD_ML.get(unit) * gpu.getOrDefault("ml", 1.0);
        if (g == null && COUNT_UNITS.contains(unit) && gpu.containsKey("개")) g = amount * gpu.get("개");
        return g == null ? null : round1(g);
    }

    // ───────── 영양·알레르기·식단·재료비 ─────────

    public NutritionAnalysis analyze(List<AnalyzeLine> lines, Integer servings) { return compute(lines, servings).analysis(); }

    public Computed compute(List<AnalyzeLine> lines, Integer servings) {
        Index ix = ix();
        List<AnalyzeLine> in = lines == null ? List.of() : lines;
        if (in.size() > 200) throw ApiException.invalid("한 번에 200줄까지 분석할 수 있어요");
        double kcal = 0, carbs = 0, protein = 0, fat = 0, sodium = 0, cost = 0;
        boolean priced = false;
        int matched = 0;
        Set<String> allergens = new HashSet<>();
        Set<String> diets = new LinkedHashSet<>(DIETS.subList(0, 5));
        List<AnalysisLine> out = new ArrayList<>();
        List<String> unmatched = new ArrayList<>();
        List<String> slugs = new ArrayList<>();
        for (AnalyzeLine l : in) {
            if (l == null || l.name() == null || l.name().isBlank()) { slugs.add(null); continue; }
            String slug = matchSlug(l.name());
            IngredientInfo info = slug == null ? null : ix.bySlug().get(slug);
            slugs.add(slug);
            Double grams = l.grams() != null && l.grams() > 0 ? l.grams() : toGrams(l.household(), info == null ? null : info.gramsPerUnit());
            double g = grams == null ? 0 : grams;
            if (info == null) {
                unmatched.add(l.name());
                out.add(new AnalysisLine(l.name(), null, round1(g), 0));
                continue;
            }
            matched++;
            Nutrition100g n = info.per100g() == null ? Nutrition100g.ZERO : info.per100g();
            double f = g / 100.0;
            kcal += n.kcal() * f; carbs += n.carbs() * f; protein += n.protein() * f; fat += n.fat() * f; sodium += n.sodiumMg() * f;
            if (info.pricePer100gKrw() != null && g > 0) { cost += info.pricePer100gKrw() * f; priced = true; }
            if (info.allergens() != null) allergens.addAll(info.allergens());
            diets.retainAll(info.diets() == null ? List.of() : info.diets());
            out.add(new AnalysisLine(l.name(), info.slug(), round1(g), round1(n.kcal() * f)));
        }
        Nutrition100g totals = new Nutrition100g(Math.round(kcal), round1(carbs), round1(protein), round1(fat), Math.round(sodium));
        // 못 찾은 재료가 있으면 식단은 장담하지 않는다(보수적으로 비움)
        if (matched == 0 || !unmatched.isEmpty()) diets.clear();
        else if (kcal > 0 && carbs * 4 / kcal <= 0.2) diets.add("LOW_CARB");
        int sv = servings == null ? 0 : servings;
        Nutrition100g per = sv > 0 ? new Nutrition100g(Math.round(kcal / sv), round1(carbs / sv), round1(protein / sv), round1(fat / sv), Math.round(sodium / sv)) : null;
        List<String> allergenList = ALLERGENS.stream().filter(allergens::contains).toList();
        List<String> dietList = DIETS.stream().filter(diets::contains).toList();
        NutritionAnalysis a = new NutritionAnalysis(totals, per, allergenList, dietList, out, unmatched, ANALYSIS_SOURCE);
        return new Computed(a, priced ? (int) Math.round(cost) : null, slugs);
    }

    static double round1(double v) { return Math.round(v * 10.0) / 10.0; }
}
