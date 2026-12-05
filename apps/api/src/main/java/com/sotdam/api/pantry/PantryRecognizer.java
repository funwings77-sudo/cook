package com.sotdam.api.pantry;

import com.sotdam.api.common.Chosung;
import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.pantry.PantryDtos.Candidate;
import com.sotdam.api.pantry.PantryDtos.PantryRecognize;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * 적은 말 → 재료 사전 항목.
 * 순서: 양·단위·조사 떼기 → 정확히 같은 이름/다른 이름(모든 언어) → 초성(2자 이상) → 이름 안에 든 재료(가장 긴 이름)
 * → 그 말을 품은 재료(여럿이면 후보) → 작은 오타(길이 3↑ 1자, 6↑ 2자).
 */
@Component
public class PantryRecognizer {
    private static final Pattern AMOUNT = Pattern.compile(
            "(약\\s*)?([0-9]+([.,/][0-9]+)?|(?<![가-힣])(한|두|세|네|다섯|반))\\s*(g|kg|mg|ml|l|그램|킬로|리터|개|알|봉지|봉|팩|모|대|쪽|컵|큰술|작은술|줌|마리|통|캔|병|장|단|송이|포기|톨|토막|줄|덩이|인분|근)(?![가-힣a-z])",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern PARTICLE = Pattern.compile("(은|는|이|가|을|를|도|만|좀|요)$");
    private static final Pattern NOISE = Pattern.compile("(조금|약간|남은|남음|있음|있어요|정도|쯤|씩)$");

    private record Name(String norm, String slug, boolean canonical, String chosung) {}

    private record Ix(long version, Map<String, Name> exact, List<Name> names) {}

    private final IngredientService dict;
    private volatile Ix ix = new Ix(-1, Map.of(), List.of());

    public PantryRecognizer(IngredientService dict) { this.dict = dict; }

    private Ix ix() {
        Ix cur = ix;
        long v = dict.version();
        if (cur.version() == v) return cur;
        synchronized (this) {
            if (ix.version() == v) return ix;
            Map<String, Name> exact = new HashMap<>();
            List<Name> names = new ArrayList<>();
            for (IngredientInfo info : dict.all()) {
                boolean first = true;
                for (String a : IngredientService.allNames(info)) {
                    String n = IngredientService.norm(a);
                    if (n.isEmpty()) continue;
                    Name nm = new Name(n, info.slug(), first, hangul(n) ? Chosung.of(n) : null);
                    first = false;
                    if (exact.putIfAbsent(n, nm) == null) names.add(nm);
                }
            }
            ix = new Ix(v, exact, List.copyOf(names));
            return ix;
        }
    }

    private static boolean hangul(String s) { return !s.isEmpty() && s.chars().allMatch(c -> c >= 0xAC00 && c <= 0xD7A3); }

    /** 양·단위·조사·괄호 설명을 떼고 사전 비교용으로 정규화 */
    public static String clean(String input) {
        if (input == null) return "";
        String t = input.trim().toLowerCase(Locale.ROOT).replaceAll("\\(.*?\\)", " ").replaceAll("\\[.*?\\]", " ");
        t = AMOUNT.matcher(t).replaceAll(" ");
        t = t.replaceAll("[0-9]+([.,][0-9]+)?", " ");
        t = IngredientService.norm(t);
        for (int k = 0; k < 2; k++) {
            String n = NOISE.matcher(t).replaceAll("");
            if (n.length() >= 1) t = n;
        }
        return t;
    }

    public PantryRecognize recognize(String input) {
        String raw = input == null ? "" : input.trim();
        String k = clean(raw);
        boolean frozen = raw.contains("냉동");
        if (frozen && k.startsWith("냉동") && k.length() > 2) k = k.substring(2);
        Ix x = ix();
        if (k.isEmpty()) return new PantryRecognize(raw, null, null, frozen ? "FREEZER" : "FRIDGE", 0, List.of());

        // 1. 정확히 같은 이름(조사를 뗀 형태도)
        Name hit = x.exact().get(k);
        if (hit == null && k.length() >= 3) {
            String p = PARTICLE.matcher(k).replaceAll("");
            if (!p.equals(k)) hit = x.exact().get(p);
        }
        if (hit != null) return found(raw, hit.slug(), hit.canonical() ? 1.0 : 0.95, List.of(), frozen);

        // 2. 초성
        if (Chosung.isChosungQuery(k) && k.length() >= 2) {
            List<String> eq = new ArrayList<>(), pre = new ArrayList<>();
            for (Name n : x.names()) {
                if (n.chosung() == null) continue;
                if (n.chosung().equals(k)) addOnce(eq, n.slug());
                else if (n.chosung().startsWith(k)) addOnce(pre, n.slug());
            }
            List<String> all = new ArrayList<>(eq);
            pre.forEach(s -> addOnce(all, s));
            if (all.isEmpty()) return unknown(raw, frozen);
            if (eq.size() == 1) return found(raw, eq.get(0), 0.7, cands(all.size() > 1 ? all : List.of()), frozen);
            if (all.size() == 1) return found(raw, all.get(0), 0.6, List.of(), frozen);
            return new PantryRecognize(raw, null, null, frozen ? "FREEZER" : "FRIDGE", 0.3, cands(all));
        }

        // 3. 적은 말 안에 재료 이름이 들어 있음("돼지 앞다리살 500g" → 돼지고기)
        String inside = dict.matchSlug(k);
        if (inside != null) return found(raw, inside, 0.85, List.of(), frozen);

        // 4. 그 말을 품은 재료(2자 이상) — 하나면 그것, 여럿이면 후보
        if (k.length() >= 2) {
            List<String> sup = new ArrayList<>();
            for (Name n : x.names()) if (n.norm().contains(k)) addOnce(sup, n.slug());
            if (sup.size() == 1) return found(raw, sup.get(0), 0.7, List.of(), frozen);
            if (sup.size() > 1) return new PantryRecognize(raw, null, null, zoneOf(dict.find(sup.get(0)).orElse(null), frozen), 0.3, cands(sup));
        }

        // 5. 작은 오타
        int len = k.codePointCount(0, k.length());
        int max = len >= 6 ? 2 : len >= 3 ? 1 : 0;
        if (max > 0) {
            int best = Integer.MAX_VALUE;
            List<String> bestSlugs = new ArrayList<>();
            for (Name n : x.names()) {
                if (Math.abs(n.norm().length() - k.length()) > max) continue;
                int d = levenshtein(k, n.norm(), max);
                if (d > max) continue;
                if (d < best) { best = d; bestSlugs.clear(); }
                if (d == best) addOnce(bestSlugs, n.slug());
            }
            if (bestSlugs.size() == 1) return found(raw, bestSlugs.get(0), best == 1 ? 0.75 : 0.6, List.of(), frozen);
            if (bestSlugs.size() > 1) return new PantryRecognize(raw, null, null, frozen ? "FREEZER" : "FRIDGE", 0.3, cands(bestSlugs));
        }
        return unknown(raw, frozen);
    }

    private PantryRecognize unknown(String raw, boolean frozen) {
        return new PantryRecognize(raw, null, null, frozen ? "FREEZER" : "FRIDGE", 0, List.of());
    }

    private PantryRecognize found(String raw, String slug, double conf, List<Candidate> cands, boolean frozen) {
        IngredientInfo info = dict.find(slug).orElse(null);
        return new PantryRecognize(raw, slug, info == null ? slug : info.name(), zoneOf(info, frozen), conf, cands);
    }

    private List<Candidate> cands(List<String> slugs) {
        List<Candidate> out = new ArrayList<>();
        for (String s : slugs) {
            if (out.size() >= 5) break;
            dict.find(s).ifPresent(i -> out.add(new Candidate(i.slug(), i.name())));
        }
        return out;
    }

    private static void addOnce(List<String> l, String s) { if (!l.contains(s)) l.add(s); }

    private static final Set<String> ROOM_SLUGS = Set.of("potato", "sweet-potato", "onion", "kabocha", "laver", "kelp", "miyeok", "water",
            "banana", "garlic");
    private static final Set<String> FRIDGE_GRAIN = Set.of("cooked-rice", "rice-cake", "white-bread", "rye-bread");

    /** 재료 분류로 두는 곳 추정(사용자가 바꿀 수 있음) */
    public static String zoneOf(IngredientInfo info, boolean frozen) {
        if (frozen) return "FREEZER";
        if (info == null) return "FRIDGE";
        if (ROOM_SLUGS.contains(info.slug())) return "ROOM";
        String g = info.group() == null ? "OTHER" : info.group();
        return switch (g) {
            case "SEASONING", "OIL", "HERB_SPICE" -> "SEASONING";
            case "GRAIN" -> FRIDGE_GRAIN.contains(info.slug()) ? "FRIDGE" : "ROOM";
            case "NUT_SEED", "LIQUOR_BASE", "OTHER", "FERMENT_STARTER" -> "ROOM";
            default -> "FRIDGE"; // 채소·과일·고기·해산물·유제품·달걀·두부
        };
    }

    /** 제한 거리 레벤슈타인(넘으면 max+1) */
    static int levenshtein(String a, String b, int max) {
        int n = a.length(), m = b.length();
        int[] prev = new int[m + 1], cur = new int[m + 1];
        for (int j = 0; j <= m; j++) prev[j] = j;
        for (int i = 1; i <= n; i++) {
            cur[0] = i;
            int rowMin = cur[0];
            for (int j = 1; j <= m; j++) {
                int c = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                cur[j] = Math.min(Math.min(cur[j - 1] + 1, prev[j] + 1), prev[j - 1] + c);
                rowMin = Math.min(rowMin, cur[j]);
            }
            if (rowMin > max) return max + 1;
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[m];
    }
}
