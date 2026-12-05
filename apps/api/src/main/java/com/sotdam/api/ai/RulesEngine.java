package com.sotdam.api.ai;

import com.sotdam.api.kitchen.FoodFacts;
import com.sotdam.api.kitchen.RecipeImporter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** AI 키가 없을 때 같은 응답 형태를 만드는 규칙 기반 엔진(engine: "RULES"). 안전 판단(곰팡이 → 버리기)은 AI가 있어도 이 규칙이 우선한다. */
public final class RulesEngine {
    private RulesEngine() {}

    public static final String DISCLAIMER = "사진·설명만으로는 확실하지 않아요. 곰팡이가 의심되면 버리세요";

    public record Ferment(String severity, String answer, List<String> checks) {}

    private static boolean any(String t, String... words) {
        for (String w : words) if (t.contains(w)) return true;
        return false;
    }

    /** 발효 문제 도우미: 색 있는·털 있는 곰팡이 → DISCARD, 하얗고 평평한 막(산막효모) → WATCH, 시큼한 냄새·기포 → OK, 멈춤 → 온도 확인 */
    public static Ferment ferment(String symptom) {
        String t = symptom == null ? "" : symptom.toLowerCase(Locale.ROOT).replace(" ", "");
        boolean mold = any(t, "곰팡", "mold", "mould");
        boolean colored = any(t, "푸른", "파란", "파랑", "초록", "녹색", "검은", "검정", "까만", "까맣", "분홍", "핑크", "빨간", "붉은", "주황", "노란곰팡",
                "blue", "green", "black", "pink", "red", "orange");
        boolean fuzzy = any(t, "털", "솜", "보송", "복슬", "뭉실", "fuzzy", "hairy", "fluffy");
        boolean rotten = any(t, "썩은", "썩는", "역한", "악취", "구린", "시체", "rotten", "putrid", "끈적한실", "실처럼늘어");
        boolean whiteFilm = any(t, "산막", "하얀막", "흰막", "흰색막", "하얀색막", "하얀거품막", "흰가루", "kahm", "whitefilm") ||
                (any(t, "하얀", "흰", "white") && any(t, "막", "필름", "film", "평평"));
        if ((mold && (colored || fuzzy)) || (fuzzy && (colored || any(t, "점", "덩어리"))) || rotten || (mold && !whiteFilm))
            return new Ferment("DISCARD", "색이 있거나 털처럼 보송한 곰팡이, 썩은 냄새는 곰팡이 독소 위험이 있어요. 아깝더라도 통째로 버리고 용기는 뜨거운 물로 씻어 말려 주세요.",
                    List.of("곰팡이 핀 부분만 걷어 내고 먹지 마세요(뿌리가 안쪽까지 퍼져요)", "용기·뚜껑·도구를 뜨거운 물로 씻고 완전히 말리기",
                            "다음에는 재료가 국물·액체에 잠기게 누르고, 손·도구를 깨끗이", "보관 온도가 너무 높지 않았는지 확인"));
        if (whiteFilm)
            return new Ferment("WATCH", "하얗고 평평한 막은 대개 산막효모예요. 해롭지는 않지만 맛과 향을 떨어뜨려요. 걷어 내고 지켜보세요. 털이 나거나 색이 생기면 버려야 해요.",
                    List.of("깨끗한 숟가락으로 막을 걷어 내기", "재료가 액체에 잠기도록 누르기(공기 닿는 면 줄이기)", "서늘한 곳으로 옮기기",
                            "털·푸른색·검은색·분홍색이 보이면 바로 버리기"));
        boolean stalled = any(t, "멈췄", "멈춘", "멈춤", "안올라", "기포가없", "거품이없", "조용", "변화가없", "발효가안", "안끓", "stall", "stuck", "nobubble");
        if (stalled)
            return new Ferment("WATCH", "발효가 멈춘 것 같다면 먼저 온도를 확인해 보세요. 너무 차가우면 효모가 쉬고, 너무 뜨거우면 지쳐요.",
                    List.of("온도 확인: 막걸리·와인 18~25℃, 빵 반죽 24~28℃, 김치는 실온 하루 뒤 냉장", "따뜻한 곳으로 옮기고 12~24시간 지켜보기",
                            "비중계가 있으면 하루 간격으로 두 번 재서 변화 확인", "단맛이 너무 강하면(당이 많으면) 물을 조금 더하기"));
        if (any(t, "시큼", "새콤", "신냄새", "시어", "시다", "신맛", "기포", "거품", "보글", "부글", "탄산", "bubbl", "sour", "fizz"))
            return new Ferment("OK", "시큼한 냄새와 보글보글 올라오는 기포는 발효가 잘 되고 있다는 신호예요.",
                    List.of("하루 한 번 냄새·색 확인", "뚜껑은 가스가 빠질 틈을 두기", "온도가 너무 오르지 않게 서늘한 곳에 두기",
                            "털 있는 곰팡이나 색이 보이면 버리기"));
        return new Ferment("WATCH", "설명만으로는 판단이 어려워요. 냄새·색·표면을 자세히 확인해 주세요.",
                List.of("표면에 털이나 색(푸른·검은·분홍)이 있는지", "냄새가 시큼한지, 썩은 냄새인지", "온도가 권장 범위 안인지", "사진을 함께 올리면 더 정확해요"));
    }

    // ───────── 재료로 레시피 아이디어 ─────────
    public record Idea(RecipeImporter.Draft draft, List<String> missing) {}

    public static Idea pantryIdea(List<String> have, Integer servings, Integer maxMinutes) {
        List<String> base = have.stream().map(String::trim).filter(s -> !s.isEmpty() && !FoodFacts.skipInShopping(s)).limit(4).toList();
        String a = base.isEmpty() ? "냉장고 재료" : base.get(0);
        String b = base.size() > 1 ? base.get(1) : null;
        boolean rice = have.stream().anyMatch(x -> x.contains("밥") || x.contains("쌀"));
        boolean tofu = have.stream().anyMatch(x -> x.contains("두부") || x.contains("된장"));
        boolean noodle = have.stream().anyMatch(x -> x.contains("면") || x.contains("국수") || x.contains("파스타"));
        String title;
        List<String> pantryNeeds;
        List<String> steps;
        if (rice) {
            String main = base.stream().filter(x -> !x.contains("밥") && !x.contains("쌀")).findFirst().orElse("채소");
            title = main + " 볶음밥";
            pantryNeeds = List.of("식용유", "간장", "대파");
            steps = List.of(main + "을(를) 잘게 썰어요.", "팬에 식용유를 두르고 대파를 1분 볶아 파 기름을 내요.", main + "을(를) 넣고 2분 볶아요.",
                    "밥을 넣고 골고루 섞으며 3분 볶아요.", "간장을 팬 가장자리에 둘러 향을 내고 마무리해요.");
        } else if (tofu) {
            title = (b == null ? a : a + "·" + b) + " 된장찌개";
            pantryNeeds = List.of("된장", "물", "대파");
            steps = List.of("재료를 한입 크기로 썰어요.", "냄비에 물 3컵을 붓고 된장 2숟가락을 풀어요.", "단단한 재료부터 넣고 끓으면 5분 더 끓여요.",
                    "나머지 재료를 넣고 5분 더 끓여요.", "대파를 올리고 불을 꺼요.");
        } else if (noodle) {
            String main = base.stream().filter(x -> !x.contains("면") && !x.contains("국수") && !x.contains("파스타")).findFirst().orElse("채소");
            title = main + " 볶음면";
            pantryNeeds = List.of("식용유", "간장", "설탕");
            steps = List.of("면을 봉지 시간대로 삶아 찬물에 헹궈요.", main + "을(를) 먹기 좋게 썰어요.", "팬에 기름을 두르고 " + main + "을(를) 2분 볶아요.",
                    "면과 간장 1숟가락, 설탕 1작은술을 넣고 1분 더 볶아요.");
        } else {
            title = (b == null ? a : a + "·" + b) + " 볶음";
            pantryNeeds = List.of("식용유", "소금", "후추");
            steps = List.of("재료를 비슷한 크기로 썰어요.", "팬을 달구고 식용유를 둘러요.", "단단한 재료부터 넣고 3분 볶아요.",
                    "나머지 재료를 넣고 2분 더 볶아요.", "소금·후추로 간을 맞춰요.");
        }
        List<RecipeImporter.DraftIngredient> ings = new ArrayList<>();
        for (String x : base) ings.add(new RecipeImporter.DraftIngredient(x, "적당량", null, null));
        List<String> missing = new ArrayList<>();
        for (String x : pantryNeeds) {
            String k = FoodFacts.key(x);
            boolean owned = have.stream().anyMatch(h -> FoodFacts.key(h).contains(k));
            if (!owned && ings.stream().noneMatch(i -> FoodFacts.key(i.name()).equals(k))) {
                ings.add(new RecipeImporter.DraftIngredient(x, "조금", null, null));
                if (!"물".equals(x)) missing.add(x);
            }
        }
        List<RecipeImporter.DraftStep> ds = new ArrayList<>();
        for (String s : steps) ds.add(new RecipeImporter.DraftStep(ds.size() + 1, s, null));
        int minutes = maxMinutes == null ? 20 : Math.min(20, maxMinutes);
        return new Idea(new RecipeImporter.Draft(title, "가진 재료로 만드는 간단 아이디어예요(규칙 기반 추천).", servings == null ? 2 : servings, minutes,
                "COOKING", "KR", rice ? "RICE" : tofu ? "SOUP" : noodle ? "NOODLE" : "SIDE", ings, ds, null, null), missing);
    }

    // ───────── 대체 재료 ─────────
    public record Sub(String name, String ratio, String note) {}

    private static final Map<String, List<Sub>> SUBS = Map.ofEntries(
            Map.entry("버터", List.of(new Sub("식용유", "버터 100g → 식용유 80g", "고소한 맛은 줄지만 부드러움은 비슷해요"), new Sub("마가린", "1:1", "맛이 조금 달라요"))),
            Map.entry("우유", List.of(new Sub("두유", "1:1", "단맛이 있는 두유는 설탕을 줄이세요"), new Sub("물 + 분유", "물 100ml + 분유 1큰술", ""))),
            Map.entry("생크림", List.of(new Sub("우유 + 버터", "우유 3 : 녹인 버터 1", "휘핑은 안 돼요"))),
            Map.entry("달걀", List.of(new Sub("으깬 바나나", "달걀 1개 → 바나나 1/2개", "빵·머핀용, 단맛이 생겨요"), new Sub("두부", "달걀 1개 → 으깬 두부 60g", "스크램블 대용"))),
            Map.entry("설탕", List.of(new Sub("꿀", "설탕 100g → 꿀 75g", "물기를 조금 줄이고, 더 빨리 타요"), new Sub("올리고당", "설탕 1 → 올리고당 1.3", "단맛이 약해요"))),
            Map.entry("강력분", List.of(new Sub("중력분", "1:1", "덜 쫄깃해요. 물을 조금 줄이세요"))),
            Map.entry("박력분", List.of(new Sub("중력분 + 전분", "중력분 85g + 옥수수 전분 15g", "케이크가 덜 폭신할 수 있어요"))),
            Map.entry("참기름", List.of(new Sub("들기름", "1:1", "향이 달라요"))),
            Map.entry("고추장", List.of(new Sub("고춧가루 + 간장 + 설탕", "고추장 1큰술 → 고춧가루 1/2큰술 + 간장 1/2큰술 + 설탕 1작은술", ""))),
            Map.entry("맛술", List.of(new Sub("청주 + 설탕", "맛술 1큰술 → 청주 1큰술 + 설탕 1/3작은술", ""))),
            Map.entry("대파", List.of(new Sub("쪽파", "1:1", ""), new Sub("양파", "대파 1대 → 양파 1/4개", "단맛이 늘어요"))),
            Map.entry("양파", List.of(new Sub("대파 흰 부분", "양파 1/2개 → 대파 1대", ""))),
            Map.entry("레몬즙", List.of(new Sub("식초", "레몬즙 1 → 식초 1/2", "향은 없어요"))),
            Map.entry("간장", List.of(new Sub("국간장 + 물", "진간장 1큰술 → 국간장 2/3큰술 + 물 1작은술", "더 짜요"))),
            Map.entry("이스트", List.of(new Sub("사워도우 스타터", "이스트 7g → 활성 스타터 100g(반죽의 물·밀가루 50g씩 빼기)", "발효 시간이 2~3배 길어요"))));

    public static List<Sub> substitutes(String ingredient) {
        String k = FoodFacts.key(ingredient);
        for (var e : SUBS.entrySet()) if (k.contains(FoodFacts.key(e.getKey()))) return e.getValue();
        return List.of();
    }
}
