package com.sotdam.api.kitchen;

import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 재료 사전(B1 IngredientService)이 없거나 모르는 재료일 때 쓰는 작은 대체 규칙표.
 * 가격은 시장 평균 '추정'값(100g당 원)이며, 장보기·식단의 예상 금액 표시에만 쓴다.
 */
public final class FoodFacts {
    private FoodFacts() {}

    /** tags: MEAT FISH DAIRY EGG GLUTEN CARB SKIP(장보기에서 뺄 것, 예: 물) */
    public record Fact(String keyword, String aisle, int pricePer100g, List<String> allergens, Set<String> tags) {}

    private static Fact f(String keyword, String aisle, int price, String allergens, String tags) {
        return new Fact(keyword, aisle, price, allergens.isBlank() ? List.of() : List.of(allergens.split(",")),
                tags.isBlank() ? Set.of() : Set.of(tags.split(",")));
    }

    private static final List<Fact> FACTS = new ArrayList<>(List.of(
            // 곡물·빵
            f("찹쌀", "GRAIN_BAKERY", 600, "", "CARB"), f("쌀", "GRAIN_BAKERY", 400, "", "CARB"), f("밥", "GRAIN_BAKERY", 300, "", "CARB"),
            f("강력분", "GRAIN_BAKERY", 250, "WHEAT", "GLUTEN,CARB"), f("박력분", "GRAIN_BAKERY", 250, "WHEAT", "GLUTEN,CARB"),
            f("중력분", "GRAIN_BAKERY", 250, "WHEAT", "GLUTEN,CARB"), f("밀가루", "GRAIN_BAKERY", 250, "WHEAT", "GLUTEN,CARB"),
            f("빵가루", "GRAIN_BAKERY", 800, "WHEAT", "GLUTEN,CARB"), f("빵", "GRAIN_BAKERY", 1200, "WHEAT", "GLUTEN,CARB"),
            f("파스타", "GRAIN_BAKERY", 600, "WHEAT", "GLUTEN,CARB"), f("스파게티", "GRAIN_BAKERY", 600, "WHEAT", "GLUTEN,CARB"),
            f("국수", "GRAIN_BAKERY", 500, "WHEAT", "GLUTEN,CARB"), f("라면", "GRAIN_BAKERY", 900, "WHEAT", "GLUTEN,CARB"),
            f("메밀", "GRAIN_BAKERY", 900, "BUCKWHEAT", "CARB"), f("누룩", "GRAIN_BAKERY", 1800, "WHEAT", "GLUTEN"),
            f("떡", "GRAIN_BAKERY", 700, "", "CARB"),
            // 채소·과일
            f("대파", "PRODUCE", 600, "", ""), f("쪽파", "PRODUCE", 1200, "", ""), f("양파", "PRODUCE", 350, "", ""),
            f("마늘", "PRODUCE", 1500, "", ""), f("감자", "PRODUCE", 450, "", "CARB"), f("고구마", "PRODUCE", 500, "", "CARB"),
            f("애호박", "PRODUCE", 600, "", ""), f("호박", "PRODUCE", 500, "", ""), f("당근", "PRODUCE", 400, "", ""),
            f("배추", "PRODUCE", 300, "", ""), f("무", "PRODUCE", 250, "", ""), f("고추", "PRODUCE", 1500, "", ""),
            f("오이", "PRODUCE", 600, "", ""), f("버섯", "PRODUCE", 1500, "", ""), f("시금치", "PRODUCE", 1000, "", ""),
            f("콩나물", "PRODUCE", 500, "", ""), f("상추", "PRODUCE", 1500, "", ""), f("깻잎", "PRODUCE", 2500, "", ""),
            f("토마토", "PRODUCE", 900, "TOMATO", ""), f("사과", "PRODUCE", 800, "", ""), f("레몬", "PRODUCE", 1500, "", ""),
            f("체리", "PRODUCE", 2500, "", ""), f("복숭아", "PRODUCE", 1200, "PEACH", ""), f("생강", "PRODUCE", 1500, "", ""),
            f("파", "PRODUCE", 600, "", ""),
            // 콩·두부·견과
            f("두부", "ETC", 700, "SOY", ""), f("땅콩", "ETC", 1500, "PEANUT", ""), f("호두", "ETC", 3500, "WALNUT", ""),
            f("잣", "ETC", 9000, "PINE_NUT", ""), f("김치", "ETC", 1000, "", ""),
            // 달걀·유제품
            f("노른자", "DAIRY_EGG", 400, "EGG", "EGG"), f("달걀", "DAIRY_EGG", 400, "EGG", "EGG"), f("계란", "DAIRY_EGG", 400, "EGG", "EGG"),
            f("우유", "DAIRY_EGG", 280, "MILK", "DAIRY"), f("버터", "DAIRY_EGG", 2500, "MILK", "DAIRY"), f("치즈", "DAIRY_EGG", 2800, "MILK", "DAIRY"),
            f("생크림", "DAIRY_EGG", 1200, "MILK", "DAIRY"), f("요거트", "DAIRY_EGG", 600, "MILK", "DAIRY"),
            // 고기·해산물
            f("삼겹살", "MEAT_SEAFOOD", 2600, "PORK", "MEAT"), f("돼지고기", "MEAT_SEAFOOD", 2200, "PORK", "MEAT"),
            f("소고기", "MEAT_SEAFOOD", 5000, "BEEF", "MEAT"), f("쇠고기", "MEAT_SEAFOOD", 5000, "BEEF", "MEAT"),
            f("닭고기", "MEAT_SEAFOOD", 1100, "CHICKEN", "MEAT"), f("닭", "MEAT_SEAFOOD", 1100, "CHICKEN", "MEAT"),
            f("오리", "MEAT_SEAFOOD", 3500, "", "MEAT"), f("베이컨", "MEAT_SEAFOOD", 2500, "PORK", "MEAT"),
            f("관찰레", "MEAT_SEAFOOD", 4000, "PORK", "MEAT"), f("햄", "MEAT_SEAFOOD", 1800, "PORK", "MEAT"),
            f("새우", "MEAT_SEAFOOD", 2500, "SHRIMP", "FISH"), f("오징어", "MEAT_SEAFOOD", 1800, "SQUID", "FISH"),
            f("고등어", "MEAT_SEAFOOD", 1200, "MACKEREL", "FISH"), f("멸치", "MEAT_SEAFOOD", 2500, "", "FISH"),
            f("조개", "MEAT_SEAFOOD", 1500, "SHELLFISH", "FISH"), f("굴", "MEAT_SEAFOOD", 2000, "SHELLFISH", "FISH"),
            f("게", "MEAT_SEAFOOD", 3000, "CRAB", "FISH"), f("참치", "MEAT_SEAFOOD", 2000, "", "FISH"),
            // 양념
            f("소금", "SEASONING", 100, "", ""), f("설탕", "SEASONING", 200, "", ""), f("간장", "SEASONING", 400, "SOY,WHEAT", ""),
            f("된장", "SEASONING", 600, "SOY", ""), f("고추장", "SEASONING", 600, "SOY,WHEAT", ""), f("고춧가루", "SEASONING", 3000, "", ""),
            f("식초", "SEASONING", 300, "", ""), f("식용유", "SEASONING", 400, "", ""), f("올리브유", "SEASONING", 1500, "", ""),
            f("참기름", "SEASONING", 3000, "", ""), f("들기름", "SEASONING", 3000, "", ""), f("이스트", "SEASONING", 2500, "", ""),
            f("후추", "SEASONING", 5000, "", ""), f("꿀", "SEASONING", 2500, "", ""), f("올리고당", "SEASONING", 500, "", ""),
            f("물엿", "SEASONING", 500, "", ""), f("맛술", "SEASONING", 400, "", ""), f("미림", "SEASONING", 400, "", ""),
            // 술·음료
            f("막걸리", "DRINK_LIQUOR", 500, "", ""), f("소주", "DRINK_LIQUOR", 500, "", ""), f("와인", "DRINK_LIQUOR", 1500, "SULFITE", ""),
            f("맥주", "DRINK_LIQUOR", 500, "", ""), f("청주", "DRINK_LIQUOR", 800, "", ""),
            f("물", "ETC", 0, "", "SKIP")));

    static {
        FACTS.sort(Comparator.comparingInt((Fact x) -> x.keyword().length()).reversed());
    }

    /** 같은 재료 판정용 키(공백·괄호 설명 제거, 소문자) */
    public static String key(String name) {
        if (name == null) return "";
        return name.replaceAll("\\(.*?\\)", "").replaceAll("[\\s·]", "").toLowerCase(Locale.ROOT);
    }

    public static Fact fact(String name) {
        String k = key(name);
        if (k.isEmpty()) return null;
        for (Fact x : FACTS) {
            // 한 글자 키워드(파·무·게·굴·잣·떡·밥·물·닭·햄·꿀)는 이름과 정확히 같거나 끝에 붙을 때만(예: "대파"는 이미 위에서 걸림)
            if (x.keyword().length() == 1 ? (k.equals(x.keyword()) || k.endsWith(x.keyword()) && k.length() <= 3) : k.contains(x.keyword())) return x;
        }
        return null;
    }

    public static String aisle(String name) {
        if (name != null && name.contains("냉동")) return "FROZEN";
        Fact x = fact(name);
        return x == null ? "ETC" : x.aisle();
    }

    public static boolean skipInShopping(String name) {
        Fact x = fact(name);
        return x != null && x.tags().contains("SKIP");
    }

    /** 그램을 알면 예상 가격(원, 10원 단위 반올림). 모르면 null */
    public static Long estPrice(String name, Double grams) {
        Fact x = fact(name);
        if (x == null || grams == null || grams <= 0 || x.pricePer100g() <= 0) return null;
        return Math.max(10, Math.round(x.pricePer100g() * grams / 100.0 / 10.0) * 10);
    }

    /** 1인분 예상 재료비(추정). 그램을 아는 재료만 합산, 하나도 모르면 null */
    public static Long costPerServing(Recipe r) {
        long sum = 0;
        boolean any = false;
        for (RecipeDtos.Ingredient i : r.getIngredients()) {
            Long p = estPrice(i.name(), i.grams());
            if (p != null) { sum += p; any = true; }
        }
        if (!any) return null;
        return Math.round(sum / (double) Math.max(1, r.getServings()) / 10.0) * 10;
    }

    public static List<String> allergens(Recipe r) {
        Set<String> out = new LinkedHashSet<>();
        for (RecipeDtos.Ingredient i : r.getIngredients()) {
            Fact x = fact(i.name());
            if (x != null) out.addAll(x.allergens());
        }
        return List.copyOf(out);
    }

    public static List<String> diets(Recipe r) {
        Set<String> tags = new LinkedHashSet<>();
        for (RecipeDtos.Ingredient i : r.getIngredients()) {
            Fact x = fact(i.name());
            if (x != null) tags.addAll(x.tags());
        }
        List<String> out = new ArrayList<>();
        boolean meat = tags.contains("MEAT"), fish = tags.contains("FISH"), dairy = tags.contains("DAIRY"), egg = tags.contains("EGG");
        if (!meat && !fish && !dairy && !egg) out.add("VEGAN");
        if (!meat && !fish) out.add("VEGETARIAN");
        if (!meat) out.add("PESCATARIAN");
        if (!tags.contains("GLUTEN")) out.add("GLUTEN_FREE");
        if (!dairy) out.add("DAIRY_FREE");
        if (!tags.contains("CARB")) out.add("LOW_CARB");
        return out;
    }

    /** 식단 조합 역할(밥·국·반찬…) 추정 — 재료 사전의 course가 없을 때 */
    public static String course(Recipe r) {
        String t = r.getTitle() == null ? "" : r.getTitle().replace(" ", "");
        String lower = t.toLowerCase(Locale.ROOT);
        if (t.endsWith("밥") || t.contains("덮밥") || t.contains("볶음밥") || t.contains("비빔밥") || t.endsWith("죽") || t.contains("김밥")
                || lower.contains("risotto") || t.contains("리조또")) return "RICE";
        if (t.contains("국수") || t.contains("파스타") || t.contains("스파게티") || t.contains("카르보나라") || t.contains("라면") || t.contains("우동")
                || t.endsWith("면")) return "NOODLE";
        if (t.contains("찌개") || t.endsWith("국") || t.endsWith("탕") || t.contains("전골") || t.contains("수프") || t.contains("스튜")) return "SOUP";
        if (t.contains("막걸리") || t.contains("단양주") || t.contains("약주") || t.contains("와인") || t.contains("담금주") || t.contains("콤부차")) return "DRINK";
        if (t.contains("김치") || t.contains("나물") || t.contains("무침") || t.contains("조림") || t.contains("장아찌") || t.contains("볶음")
                || t.endsWith("전") || t.contains("계란말이") || t.contains("달걀말이")) return "SIDE";
        if (t.contains("샐러드")) return "SALAD";
        if (t.contains("소스") || t.contains("드레싱")) return "SAUCE";
        if ("BAKING".equals(r.getCategory())) return t.contains("쿠키") || t.contains("케이크") || t.contains("타르트") ? "DESSERT" : "BREAD";
        if ("FERMENTATION".equals(r.getCategory())) return "PRESERVE";
        return "MAIN";
    }

    private static final Pattern LEADING_NUMBER = Pattern.compile("^\\s*([0-9]+(?:\\.[0-9]+)?(?:/[0-9]+)?)(.*)$");

    /** "1/2대" × 2 → "1대". 숫자로 시작하지 않으면 "(×1.5)"를 붙인다. factor가 1이면 그대로 */
    public static String scaleAmount(String household, double factor) {
        if (household == null || household.isBlank() || Math.abs(factor - 1) < 1e-9) return household;
        Matcher m = LEADING_NUMBER.matcher(household);
        if (m.matches()) {
            Double v = parseNumber(m.group(1));
            if (v != null) return fmt(v * factor) + m.group(2);
        }
        return household + " (×" + fmt(factor) + ")";
    }

    public static Double parseNumber(String s) {
        try {
            if (s.contains("/")) {
                String[] p = s.split("/");
                return Double.parseDouble(p[0]) / Double.parseDouble(p[1]);
            }
            return Double.parseDouble(s);
        } catch (Exception e) { return null; }
    }

    public static String fmt(double v) {
        double r = Math.round(v * 10) / 10.0;
        return r == Math.floor(r) ? String.valueOf((long) r) : String.valueOf(r);
    }
}
