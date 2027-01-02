package com.sotdam.api.oldbook;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** 옛 계량 → 오늘의 양: 원문에 적힌 양만 */
class OldMeasuresTest {
    private static List<String> steps(String sys, String text) { return OldMeasures.read(sys, List.of(), List.of(), List.of(text)).stream().map(p -> p.old() + "=" + p.now()).toList(); }
    private static List<String> pl(String amount, String note) { return OldMeasures.read("PL", List.of(new OldMeasures.Line("mąka", amount, note)), List.of(), List.of()).stream().map(p -> p.what() + ":" + p.old() + "=" + p.now()).toList(); }

    @Test void 영국과_미국의_파인트는_다르다() {
        assertThat(steps("UK", "Put three or four pints of broth in a stewpan")).containsExactly("three or four pints of broth=1.7~2.3L");
        assertThat(steps("US", "one pint of milk, and boil")).containsExactly("one pint of milk=470ml");
        assertThat(steps("US", "2½ quarts water")).containsExactly("2½ quarts water=2.4L");
    }

    @Test void 반과_사분의_일을_읽는다() {
        assertThat(steps("UK", "three-quarters of a pound of fresh butter;")).containsExactly("three-quarters of a pound of fresh butter=340g");
        assertThat(steps("UK", "three pounds and a half of sugar,")).containsExactly("three pounds and a half of sugar=1.6kg");
        assertThat(steps("UK", "half a teacup of water")).containsExactly("half a teacup of water=75ml");
        assertThat(steps("US", "one quarter pound of pork")).containsExactly("one quarter pound of pork=110g");
    }

    @Test void 양이_아닌_말은_건너뛴다() {
        assertThat(steps("UK", "then well pound them in a mortar, and add a small teacup of juice")).as("빻다(pound) · 크기를 모르는 작은 찻잔").isEmpty();
        assertThat(steps("RU", "фунта паюсной икры")).as("수를 읽지 못한 글").isEmpty();
        assertThat(steps(null, "one pint")).isEmpty();
    }

    @Test void 러시아와_헝가리() {
        assertThat(steps("RU", "три фунта творога, два золотника дрожжей")).containsExactly("три фунта творога=1.2kg", "два золотника дрожжей=8.5g");
        assertThat(steps("RU", "Фунтъ муки")).containsExactly("Фунтъ муки=410g");
        assertThat(steps("HU", "25 deka cukorport, három deka élesztőt")).containsExactly("25 deka cukorport=250g", "három deka élesztőt=30g");
    }

    @Test void 폴란드_책은_적힌_오늘의_양과_맞을_때만() {
        assertThat(pl("400g", "oryg. 1 funt")).containsExactly("mąka:1 funt=400g");
        assertThat(pl("50g", "drobno; oryg. 4 łuty; przeliczono")).containsExactly("mąka:4 łuty=50g");
        assertThat(pl("17L", "oryg. 1 kwarta")).as("자료에 섞인 틀린 환산").isEmpty();
        assertThat(pl("3", "oryg. kilka cebul")).isEmpty();
    }

    @Test void 재료_줄에_양이_있으면_순서_글의_같은_양을_또_보이지_않는다() {
        assertThat(OldMeasures.read("US", List.of(), List.of("one pound of fish"), List.of("Wash one pound of fish"))).hasSize(1);
    }
}
