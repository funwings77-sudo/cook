package com.sotdam.api.kitchen;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.Charset;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 링크 가져오기: 웹페이지에 표시된 레시피 정보(JSON-LD · 마이크로데이터)를 그대로 읽는다 */
class ImportPageTest {
    static String ld(String json) { return "<html><head><script type=\"application/ld+json\">" + json + "</script></head></html>"; }

    static List<String> ings(RecipeImporter.Draft d) { return d.ingredients().stream().map(i -> i.name() + "=" + i.household()).toList(); }
    static List<String> steps(RecipeImporter.Draft d) { return d.steps().stream().map(RecipeImporter.DraftStep::text).toList(); }

    @Test
    void 묶음_구역과_여러_시간_모양을_읽는다() {
        RecipeImporter.Draft d = RecipeImporter.parseJsonLd(ld("""
            {"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Recipe","NewsArticle"],"name":"Garlic &amp; Herb Bread","recipeYield":["8","8 slices"],
             "totalTime":"P0Y0M0DT1H30M0.000S","recipeIngredient":["1&frac12; cups flour, sifted","&frac12; tsp salt","2 cloves garlic (minced)","1,000 ml water"],
             "recipeInstructions":[{"@type":"HowToSection","name":"Dough","itemListElement":[{"@type":"HowToStep","text":"<p>Mix flour &amp; salt.</p>"},{"@type":"HowToStep","name":"Knead for 10 minutes."}]},{"@type":"HowToStep","text":"Bake."}]}]}"""), "https://example.com/a");
        assertThat(d.title()).isEqualTo("Garlic & Herb Bread");
        assertThat(d.servings()).isEqualTo(8);
        assertThat(d.minutes()).isEqualTo(90);
        assertThat(ings(d)).containsExactly("flour=1½ cups", "salt=½ tsp", "garlic=2 cloves", "water=1,000 ml");
        assertThat(d.ingredients().get(0).note()).isEqualTo("sifted");
        assertThat(d.ingredients().get(2).note()).isEqualTo("minced");
        assertThat(d.ingredients().get(3).grams()).isEqualTo(1000.0);
        assertThat(steps(d)).containsExactly("Mix flour & salt.", "Knead for 10 minutes.", "Bake.");
        assertThat(d.steps().get(1).timerSeconds()).isEqualTo(600);
    }

    @Test
    void 깨진_정보와_한_덩어리_순서도_읽는다() {
        RecipeImporter.Draft d = RecipeImporter.parseJsonLd(ld("""
            {"@type":"Recipe","name":"된장찌개","recipeYield":"12345678901234567890","recipeIngredient":"두부 1/2모, 된장 2큰술, 애호박 1/3개",
             "recipeInstructions":"1. 물을 끓인다. 2. 된장을 푼다. 3. 두부를 넣고
             5분 끓인다.",}"""), "https://example.com/b");
        assertThat(ings(d)).containsExactly("두부=1/2모", "된장=2큰술", "애호박=1/3개");
        assertThat(steps(d)).hasSize(3).startsWith("물을 끓인다.", "된장을 푼다.");
        assertThat(d.minutes()).isNull();
    }

    @Test
    void 마이크로데이터만_있는_페이지를_읽는다() {
        String html = """
            <div itemscope itemtype="http://schema.org/Recipe"><h1 itemprop="name">애호박전</h1>
            <meta itemprop="recipeYield" content="2인분"><time itemprop="totalTime" datetime="PT20M">20분</time>
            <ul><li itemprop="recipeIngredient"><span>애호박</span> <b>1개</b></li><li itemprop="recipeIngredient">소금 약간</li></ul>
            <div itemprop="recipeInstructions"><ol><li>애호박을 <div>둥글게</div> 썰어요.</li><li>노릇하게 부쳐요.</li></ol></div></div><p>광고 문구</p>""";
        RecipeImporter.Draft d = RecipeImporter.parseMicrodata(html, "https://example.com/c");
        assertThat(d.title()).isEqualTo("애호박전");
        assertThat(d.servings()).isEqualTo(2);
        assertThat(d.minutes()).isEqualTo(20);
        assertThat(ings(d)).containsExactly("애호박=1개", "소금=약간");
        assertThat(String.join(" ", steps(d))).contains("노릇하게 부쳐요.").doesNotContain("광고");
        assertThat(RecipeImporter.parseMicrodata("<p>재료 두부 1모</p>", "https://example.com/d")).as("표시 없는 본문은 읽지 않는다").isNull();
    }

    @Test
    void 오래된_한국_사이트의_글자도_깨지지_않는다() {
        byte[] b = "<meta http-equiv='Content-Type' content='text/html; charset=euc-kr'><p>똠얌꿍 찌개</p>".getBytes(Charset.forName("MS949"));
        assertThat(RecipeImporter.decode(b, "text/html")).contains("똠얌꿍 찌개");
        assertThat(RecipeImporter.decode("두부".getBytes(java.nio.charset.StandardCharsets.UTF_8), "text/html")).isEqualTo("두부");
    }

    @Test
    void 겹친_괄호는_메모로_남긴다() {
        RecipeImporter.DraftIngredient i = RecipeImporter.parseIngredient("1 dashi packet ((awase dashi))");
        assertThat(i.name()).isEqualTo("dashi packet");
        assertThat(i.household()).isEqualTo("1");
        assertThat(i.note()).isEqualTo("awase dashi");
    }

    @Test
    void 타이머는_적힌_시간만() {
        assertThat(RecipeImporter.timerOf("1시간 반 끓여요")).isEqualTo(5400);
        assertThat(RecipeImporter.timerOf("한 시간 둔다")).isEqualTo(3600);
        assertThat(RecipeImporter.timerOf("10분간 볶고 30초 뒤집어요")).isEqualTo(630);
        assertThat(RecipeImporter.timerOf("Simmer for 1 hour 20 minutes")).isEqualTo(4800);
        assertThat(RecipeImporter.timerOf("3분의 1로 줄 때까지 끓여요")).isNull();
        assertThat(RecipeImporter.timerOf("2인분 분량을 넣어요")).isNull();
    }
}
