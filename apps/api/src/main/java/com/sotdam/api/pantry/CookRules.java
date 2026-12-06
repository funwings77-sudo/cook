package com.sotdam.api.pantry;

import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.recipe.RecipeDtos;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * v5 맞추기 규칙: 재료 무게 추정, 같은 종류(가족) 지도, 양 → 그램.
 * 가족은 바꿔 써도 요리가 크게 달라지지 않는 것만 작게 정했다(알레르기가 다른 재료끼리는 묶지 않는다 — 맞출 때도 한 번 더 확인).
 */
public final class CookRules {
    private CookRules() {}

    // ───────── 같은 종류 ─────────
    private static final Map<String, String> FAMILY_BY_SLUG = Map.ofEntries(
            Map.entry("green-onion", "pa"), Map.entry("scallion", "pa"),
            Map.entry("pork", "pork"), Map.entry("pork-belly", "pork"),
            Map.entry("beef", "beef"),
            Map.entry("chicken", "chicken"), Map.entry("chicken-breast", "chicken"),
            Map.entry("sugar", "sugar"), Map.entry("brown-sugar", "sugar"),
            Map.entry("salt", "salt"), Map.entry("sea-salt", "salt"),
            Map.entry("cheese", "cheese"), Map.entry("mozzarella", "cheese"),
            Map.entry("cooking-oil", "oil"),
            Map.entry("soy-sauce", "soy"),
            Map.entry("gochugaru", "gochugaru"),
            Map.entry("flour", "flour"),
            Map.entry("vinegar", "vinegar"), Map.entry("wine-vinegar", "vinegar"));

    /** 사전에 없는 이름일 때 쓰는 낱말 → 가족(앞에서부터, 긴 낱말 먼저) */
    private static final List<Map.Entry<String, String>> FAMILY_WORDS = List.of(
            Map.entry("돼지고기", "pork"), Map.entry("삼겹", "pork"), Map.entry("앞다리", "pork"), Map.entry("목살", "pork"), Map.entry("돼지", "pork"),
            Map.entry("소고기", "beef"), Map.entry("쇠고기", "beef"), Map.entry("한우", "beef"), Map.entry("차돌", "beef"),
            Map.entry("닭가슴", "chicken"), Map.entry("닭다리", "chicken"), Map.entry("닭고기", "chicken"), Map.entry("닭봉", "chicken"), Map.entry("닭날개", "chicken"),
            Map.entry("대파", "pa"), Map.entry("쪽파", "pa"), Map.entry("실파", "pa"), Map.entry("송송파", "pa"),
            Map.entry("진간장", "soy"), Map.entry("양조간장", "soy"), Map.entry("국간장", "soy"), Map.entry("조선간장", "soy"),
            Map.entry("백설탕", "sugar"), Map.entry("황설탕", "sugar"), Map.entry("흑설탕", "sugar"), Map.entry("설탕", "sugar"),
            Map.entry("굵은고춧가루", "gochugaru"), Map.entry("고운고춧가루", "gochugaru"), Map.entry("고춧가루", "gochugaru"),
            Map.entry("카놀라유", "oil"), Map.entry("포도씨유", "oil"), Map.entry("해바라기유", "oil"), Map.entry("콩기름", "oil"), Map.entry("식용유", "oil"),
            Map.entry("중력분", "flour"), Map.entry("다목적밀가루", "flour"),
            Map.entry("꽃소금", "salt"), Map.entry("천일염", "salt"), Map.entry("굵은소금", "salt"));

    public static String family(String slug, String normName) {
        if (slug != null) {
            String f = FAMILY_BY_SLUG.get(slug);
            if (f != null) return f;
            return null; // 사전에 있는 재료인데 가족이 없으면 이름으로 억지로 묶지 않는다
        }
        if (normName == null || normName.isEmpty()) return null;
        for (var e : FAMILY_WORDS) if (normName.contains(e.getKey())) return e.getValue();
        return null;
    }

    // ───────── 기본 양념 ─────────
    public static final Set<String> BASIC_SLUGS = Set.of("salt", "black-pepper", "water", "sugar", "cooking-oil", "soy-sauce");
    public static final Set<String> BASIC_FAMILIES = Set.of("salt", "sugar", "oil", "soy");
    public static final Set<String> BASIC_NORMS = PantryDtos.BASIC_SEASONINGS.stream().map(IngredientService::norm).collect(Collectors.toSet());

    public static boolean isBasic(String slug, String family, String normName) {
        return (slug != null && BASIC_SLUGS.contains(slug)) || (family != null && BASIC_FAMILIES.contains(family)) || BASIC_NORMS.contains(normName);
    }

    // ───────── 재료 무게 ─────────
    private static final Set<String> SEASONING_GROUPS = Set.of("SEASONING", "OIL", "HERB_SPICE");
    private static final Set<String> PROTEIN_STAPLE_GROUPS = Set.of("MEAT", "SEAFOOD", "SOY_LEGUME", "GRAIN");
    private static final Set<String> GARNISH_SLUGS = Set.of("sesame", "perilla-seed", "parsley", "scallion", "pine-nut", "coriander", "laver", "basil");
    private static final List<String> GARNISH_WORDS = List.of("통깨", "깨소금", "참깨", "깨", "파슬리", "쪽파", "실파", "잣", "고수", "김가루", "송송");
    private static final List<String> OPTIONAL_WORDS = List.of("선택", "취향", "생략가능", "생략해도", "없어도", "optional", "옵션");
    private static final Set<String> COMMON_NORMS = PantryDtos.COMMON_SEASONINGS.stream().map(IngredientService::norm).collect(Collectors.toSet());

    /** 레시피 재료 줄들의 무게(재료 순서). 크리에이터가 정한 role이 있으면 그것을 쓴다. */
    public static List<String> inferRoles(List<RecipeDtos.Ingredient> ings, Function<String, IngredientInfo> bySlug) {
        int n = ings.size();
        String[] roles = new String[n];
        double[] grams = new double[n];
        IngredientInfo[] infos = new IngredientInfo[n];
        for (int k = 0; k < n; k++) {
            RecipeDtos.Ingredient i = ings.get(k);
            IngredientInfo info = i.ingredientSlug() == null ? null : bySlug.apply(i.ingredientSlug());
            infos[k] = info;
            grams[k] = gramsOf(i, info);
            String set = i.role() == null ? null : i.role().trim().toUpperCase(Locale.ROOT);
            if (set != null && PantryDtos.ROLES.contains(set)) { roles[k] = set; continue; }
            String nm = IngredientService.norm(i.name());
            String text = IngredientService.norm((i.name() == null ? "" : i.name()) + " " + (i.household() == null ? "" : i.household()) + " "
                    + (i.note() == null ? "" : i.note())) + " " + (i.name() == null ? "" : i.name().toLowerCase(Locale.ROOT));
            String group = info == null ? null : info.group();
            if (containsAny(text, OPTIONAL_WORDS)) roles[k] = "OPTIONAL";
            else if (isGarnish(i, info, nm, text, grams[k])) roles[k] = "GARNISH";
            else if ((group != null && SEASONING_GROUPS.contains(group)) || "water".equals(i.ingredientSlug())
                    || (grams[k] <= 30 && (COMMON_NORMS.contains(nm) || (info == null && COMMON_NORMS.stream().anyMatch(c -> c.length() >= 2 && nm.endsWith(c))))))
                roles[k] = "SEASONING";
        }
        // 주재료: 양념이 아닌 것 중 무게가 큰 1~3개 + 단백질·주식 재료(충분한 양)
        List<Integer> rest = new ArrayList<>();
        for (int k = 0; k < n; k++) if (roles[k] == null) rest.add(k);
        rest.sort(Comparator.comparingDouble((Integer k) -> grams[k]).reversed());
        int mains = 0;
        if (!rest.isEmpty()) {
            double top = grams[rest.get(0)];
            for (int idx = 0; idx < rest.size() && mains < 3; idx++) {
                int k = rest.get(idx);
                if (idx == 0 ? top > 0 : grams[k] >= Math.max(50, top * 0.33)) { roles[k] = "MAIN"; mains++; }
            }
            for (int k : rest) {
                if (roles[k] != null || mains >= 4) continue;
                String g = infos[k] == null ? null : infos[k].group();
                if (g != null && PROTEIN_STAPLE_GROUPS.contains(g) && (grams[k] >= 50 || grams[k] == 0)) { roles[k] = "MAIN"; mains++; }
            }
            if (mains == 0) roles[rest.get(0)] = "MAIN"; // 양을 하나도 모르면 첫 재료
            // 아주 조금 쓰는 재료(5g 이하, 또는 양념 아닌 재료 무게의 3% 미만)는 곁들임: 없어도 '바로 가능'을 막지 않게
            double total = 0;
            for (int k : rest) total += grams[k];
            for (int k : rest) {
                if (roles[k] != null || grams[k] <= 0) continue;
                if (grams[k] <= 5 || grams[k] < total * 0.03) roles[k] = "GARNISH";
            }
        }
        List<String> out = new ArrayList<>(n);
        for (int k = 0; k < n; k++) out.add(roles[k] == null ? "SUB" : roles[k]);
        return out;
    }

    private static boolean isGarnish(RecipeDtos.Ingredient i, IngredientInfo info, String nm, String text, double g) {
        if (text.contains("고명") || text.contains("장식") || text.contains("토핑")) return true;
        boolean kind = (info != null && GARNISH_SLUGS.contains(info.slug())) || GARNISH_WORDS.stream().anyMatch(nm::startsWith);
        if (!kind) return false;
        if (g > 0) return g <= 10;
        String h = i.household() == null ? "" : i.household().replace(" ", "");
        return h.isEmpty() || h.contains("약간") || h.contains("조금") || h.contains("꼬집") || h.contains("작은술") || h.contains("적당");
    }

    private static boolean containsAny(String t, List<String> words) {
        for (String w : words) if (t.contains(w)) return true;
        return false;
    }

    /** 레시피 한 줄의 그램(레시피 전체 인원 기준). 모르면 0 */
    public static double gramsOf(RecipeDtos.Ingredient i, IngredientInfo info) {
        if (i.grams() != null && i.grams() > 0) return i.grams();
        Double g = IngredientService.toGrams(i.household(), info == null ? null : info.gramsPerUnit());
        return g == null ? 0 : g;
    }

    /** 사용자가 적은 양 → 그램. 바꿀 수 없으면 null */
    public static Double userGrams(Double qty, String unit, IngredientInfo info) {
        if (qty == null || qty <= 0 || unit == null) return null;
        Map<String, Double> gpu = info == null || info.gramsPerUnit() == null ? Map.of() : info.gramsPerUnit();
        return switch (unit) {
            case "g" -> qty;
            case "kg" -> qty * 1000;
            case "ml" -> qty * gpu.getOrDefault("ml", 1.0);
            case "L" -> qty * 1000 * gpu.getOrDefault("ml", 1.0);
            case "컵", "큰술", "작은술" -> gpu.containsKey(unit) ? qty * gpu.get(unit)
                    : qty * IngredientService.HOUSEHOLD_ML.get(unit) * gpu.getOrDefault("ml", 1.0);
            default -> gpu.containsKey(unit) ? qty * gpu.get(unit) : null; // 개·모·대·쪽·줌
        };
    }

    public static String encode(List<String> roles) { return roles.isEmpty() ? "" : String.join("|", roles); }

    public static List<String> decode(String s) {
        if (s == null || s.isBlank()) return List.of();
        return Arrays.asList(s.split("[|]"));
    }
}
