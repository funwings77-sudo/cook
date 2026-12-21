package com.sotdam.api.extract;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import org.junit.jupiter.api.Test;

class SpeechRecipeTest {
    static final Map<String, String> DICT = Map.ofEntries(
            Map.entry("김치", "kimchi"), Map.entry("밥", "rice"), Map.entry("돼지고기", "pork"), Map.entry("고춧가루", "gochugaru"),
            Map.entry("간장", "soy-sauce"), Map.entry("참기름", "sesame-oil"), Map.entry("식용유", "oil"), Map.entry("대파", "green-onion"),
            Map.entry("설탕", "sugar"), Map.entry("달걀", "egg"), Map.entry("물", "water"), Map.entry("소금", "salt"));
    /** 실제 사전처럼 이름에 별칭이 들어 있으면 맞춘다(한 글자 별칭은 같을 때만) */
    static final Function<String, String> MATCH = w -> {
        if (DICT.containsKey(w)) return DICT.get(w);
        return DICT.entrySet().stream().filter(e -> e.getKey().length() >= 2 && w.contains(e.getKey()))
                .max(java.util.Comparator.comparingInt(e -> e.getKey().length())).map(Map.Entry::getValue).orElse(null);
    };

    static Transcriber.Segment seg(double t, String text) { return new Transcriber.Segment(t, t + 5, text); }

    @Test
    void 말에서_재료_분량_순서를_나눈다() {
        var r = SpeechRecipe.parse(List.of(
                seg(0, "안녕하세요 오늘은 김치볶음밥을 만들어 볼게요. 두 사람 먹을 거예요."),
                seg(8, "먼저 팬에 식용유 한 큰술 두르고 대파 반 대를 넣어서 파기름을 내요."),
                seg(20, "돼지고기 200그램 넣고 볶아 주세요."),
                seg(31, "김치는 한 컵 반 정도 넣고 3분 정도 더 볶아요."),
                seg(45, "고춧가루 1큰술, 간장 두 스푼, 설탕 약간 넣어요."),
                seg(58, "밥 두 공기 넣고 잘 섞어 줍니다."),
                seg(70, "불을 끄고 참기름 한 바퀴 둘러서 완성이에요.")), MATCH);

        var byName = r.ingredients().stream().collect(java.util.stream.Collectors.toMap(SpeechRecipe.Ingredient::name, i -> i.household() == null ? "-" : i.household()));
        assertThat(byName).containsEntry("식용유", "1큰술").containsEntry("대파", "1/2대").containsEntry("돼지고기", "200g")
                .containsEntry("김치", "1과 1/2컵").containsEntry("고춧가루", "1큰술").containsEntry("간장", "2큰술")
                .containsEntry("설탕", "약간").containsEntry("밥", "2공기").containsEntry("참기름", "-");
        assertThat(r.ingredients().get(0).name()).as("처음 말한 순서 · 요리 이름(김치볶음밥)은 재료 아님").isEqualTo("식용유");
        assertThat(r.ingredients().stream().filter(i -> i.slug().equals("kimchi")).findFirst().orElseThrow().atSecond()).isEqualTo(31);
        assertThat(r.servings()).isEqualTo(2);
        assertThat(r.steps()).hasSizeGreaterThanOrEqualTo(5);
        assertThat(r.steps().stream().filter(s -> s.text().contains("3분")).findFirst().orElseThrow().timerSeconds()).isEqualTo(180);
        assertThat(r.steps().get(0).startSecond()).isEqualTo(8);
    }

    @Test
    void 낱말_속_글자를_분량으로_읽지_않는다() {
        var r = SpeechRecipe.parse(List.of(seg(0, "고추장이 컵에 묻으면 닦아요. 대파를 넣고 볶아요.")), MATCH);
        assertThat(r.ingredients()).extracting(SpeechRecipe.Ingredient::household).containsOnlyNulls();
        assertThat(SpeechRecipe.number("다섯")).isEqualTo("5");
        assertThat(SpeechRecipe.timer("한 10분 끓여 주세요")).isEqualTo(600);
        assertThat(SpeechRecipe.timer("1분 30초만 데쳐요")).isEqualTo(90);
    }

    @Test
    void 실제_받아쓰기_버릇을_바로잡는다() {
        // 브라우저 Whisper(base)가 실제로 적은 글: '두 공기' → '도 공기', 요리 이름이 띄어 적힘, 소개 문장
        var r = SpeechRecipe.parse(List.of(
                seg(0, "오늘은 김치 볶음밥을 만들어 볼게요."),
                seg(5, "팬에 식용유 한 큰술 두르고 대파 반대를 넣어서 볶아요."),
                seg(20, "밥도 공기 넣고 잘 섞어줍니다."),
                seg(30, "불을 끄고 참기름 한 작은 술 둘러서 완성이에요")), MATCH);
        var byName = r.ingredients().stream().collect(java.util.stream.Collectors.toMap(SpeechRecipe.Ingredient::name, i -> i.household() == null ? "-" : i.household()));
        assertThat(byName).containsEntry("밥", "2공기").containsEntry("대파", "1/2대").containsEntry("참기름", "1작은술");
        assertThat(r.steps().get(0).text()).as("소개 문장은 순서가 아님").startsWith("팬에");
    }
}
