package com.sotdam.api.extract;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** 레시피 추출의 순수 로직(장면 고르기 · 초안 만들기 · 형식 판별) — 서버 · AI 없이 */
class ExtractLogicTest {

    static int[] flat(int v) { int[] a = new int[576]; Arrays.fill(a, v); return a; }

    static java.awt.image.BufferedImage solid(int rgb) {
        var img = new java.awt.image.BufferedImage(64, 36, java.awt.image.BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < 36; y++) for (int x = 0; x < 64; x++) img.setRGB(x, y, rgb);
        return img;
    }

    @Test
    void 밝기는_같고_색만_바뀐_장면도_고른다() {
        var red = solid(0xFF0000); var green = solid(0x008000); // 밝기 76 · 75 — 흑백으로는 같은 장면
        List<FrameSelector.Thumb> t = new java.util.ArrayList<>();
        for (int i = 0; i < 20; i++) {
            var img = i < 10 ? red : green;
            t.add(new FrameSelector.Thumb(i, MediaTools.luma(img), MediaTools.chroma(img)));
        }
        assertThat(FrameSelector.diff(t.get(9).luma(), t.get(10).luma())).isLessThan(4);
        assertThat(FrameSelector.diff(t.get(9), t.get(10))).isGreaterThan(50);
        assertThat(FrameSelector.select(t, 8)).contains(10);
    }

    @Test
    void 장면은_변화가_큰_곳과_마지막을_고르고_긴_정지구간도_채운다() {
        // 0~59초(1초 간격): 0~9 어두운 인트로(검은 화면), 10~19 장면 A, 20 에서 장면 B, 21~49 오래 끓이기(같은 화면), 50 에서 장면 C(완성)
        List<FrameSelector.Thumb> t = new ArrayList<>();
        for (int i = 0; i < 60; i++) {
            int v = i < 10 ? 3 : i < 20 ? 80 : i < 50 ? 150 : 220;
            t.add(new FrameSelector.Thumb(i, flat(v)));
        }
        List<Integer> pick = FrameSelector.select(t, 8);
        assertThat(pick).hasSize(8);
        assertThat(pick).contains(59, 10, 20, 50);           // 마지막 · 첫 밝은 장면 · 장면이 바뀐 곳
        assertThat(pick).noneMatch(i -> i < 10);              // 검은 화면은 고르지 않음
        assertThat(pick.stream().filter(i -> i > 20 && i < 50).count()).isGreaterThanOrEqualTo(2); // 오래 끓이는 구간도 들어감
        assertThat(pick).isSorted();
    }

    @Test
    void 후보가_적으면_모두_고른다() {
        List<FrameSelector.Thumb> t = List.of(new FrameSelector.Thumb(0, flat(100)), new FrameSelector.Thumb(1, flat(120)));
        assertThat(FrameSelector.select(t, 24)).containsExactly(0, 1);
        assertThat(FrameSelector.select(List.of(), 24)).isEmpty();
    }

    @Test
    void 후보_간격과_시각_표시() {
        assertThat(FrameSelector.candidateFps(30, 120)).isEqualTo(2.0);     // 짧은 영상: 초당 2장까지
        assertThat(FrameSelector.candidateFps(900, 120)).isCloseTo(0.1333, org.assertj.core.data.Offset.offset(0.001));
        assertThat(FrameSelector.clock(83)).isEqualTo("1:23");
        assertThat(FrameSelector.clock(3725)).isEqualTo("1:02:05");
    }

    @Test
    void 초안은_재료를_합치고_근거와_영상_시각을_검사한다() throws Exception {
        JsonNode n = Json.MAPPER.readTree("""
                {"title":"돼지고기 김치찌개","summary":"","servings":2,"minutes":30,"category":"COOKING",
                 "ingredients":[
                   {"name":"김치","amount":"2컵","grams":300,"evidence":"SPOKEN","atSecond":15,"note":"잘 익은 것"},
                   {"name":"고춧가루","amount":"1큰술","grams":0,"evidence":"TEXT","atSecond":40,"note":"볶을 때"},
                   {"name":"고춧가루 ","amount":"1작은술","grams":0,"evidence":"SEEN","atSecond":120,"note":"마무리"},
                   {"name":"설탕","amount":"","grams":0,"evidence":"WHATEVER","atSecond":9999,"note":""},
                   {"name":"","amount":"1개","grams":0,"evidence":"SEEN","atSecond":1,"note":""}],
                 "steps":[
                   {"text":"김치를 참기름에 5분 볶아요","timerSeconds":0,"startSecond":30,"evidence":"SPOKEN"},
                   {"text":"물을 붓고 끓여요","timerSeconds":600,"startSecond":10,"evidence":"SEEN"},
                   {"text":"두부를 넣어요","timerSeconds":0,"startSecond":200,"evidence":"SEEN"}],
                 "tips":["간은 마지막에"],"confidence":80}
                """);
        DraftBuilder.Built b = DraftBuilder.build(n, "영상", 300, false, ExtractDtos.VIDEO_EVIDENCE);
        assertThat(b.draft().ingredients()).hasSize(3);
        var gochu = b.draft().ingredients().get(1);
        assertThat(gochu.household()).isEqualTo("1큰술 + 1작은술");
        assertThat(gochu.note()).isEqualTo("볶을 때 · 마무리");
        assertThat(b.ingredients().get(1).evidence()).isEqualTo("TEXT");   // 더 믿을 만한 근거
        assertThat(b.ingredients().get(1).atSecond()).isEqualTo(40);       // 처음 넣은 시각
        assertThat(b.ingredients().get(2).evidence()).isEqualTo("ESTIMATED"); // 모르는 근거 → 추정
        assertThat(b.ingredients().get(2).atSecond()).isNull();             // 영상보다 긴 시각은 버림
        assertThat(b.draft().ingredients().get(2).household()).isEqualTo("적당량");
        assertThat(b.draft().ingredients().get(0).grams()).isEqualTo(300.0);
        assertThat(b.draft().steps().get(0).timerSeconds()).isEqualTo(300);   // 글에서 5분 읽기
        assertThat(b.draft().steps().get(1).timerSeconds()).isEqualTo(600);
        assertThat(b.steps().get(1).startSecond()).isNull();                  // 시각이 거꾸로 가면 버림
        assertThat(b.steps().get(2).startSecond()).isEqualTo(200);
        assertThat(b.tips()).containsExactly("간은 마지막에");
        assertThat(DraftBuilder.confidence(b, -1)).isBetween(60, 80);
    }

    @Test
    void 사진이면_말_근거와_시각을_쓰지_않고_글_레시피는_분량을_지어내지_않는다() throws Exception {
        JsonNode n = Json.MAPPER.readTree("""
                {"title":"","ingredients":[{"name":"두부","amount":"","grams":0,"evidence":"SPOKEN","note":""},
                                           {"name":"물","amount":"","grams":0,"evidence":"ESTIMATED","note":"원문에 없음"}],
                 "steps":[{"text":"두부를 썰어요","timerSeconds":0,"evidence":"TEXT"}],"tips":[],"confidence":90}
                """);
        DraftBuilder.Built b = DraftBuilder.build(n, "사진에서 옮긴 레시피", 0, true, ExtractDtos.PHOTO_EVIDENCE);
        assertThat(b.draft().title()).isEqualTo("사진에서 옮긴 레시피");
        assertThat(b.ingredients().get(0).evidence()).isEqualTo("ESTIMATED");
        assertThat(b.ingredients().get(0).atSecond()).isNull();
        assertThat(b.draft().ingredients().get(0).household()).isEmpty();      // 적혀 있지 않은 분량은 비움
        assertThat(b.draft().ingredients().get(1).household()).isEqualTo("적당량");
        assertThat(b.steps().get(0).startSecond()).isNull();
    }

    @Test
    void 확신도는_추정_재료가_많을수록_후보_확신도가_낮을수록_내려간다() throws Exception {
        JsonNode seen = Json.MAPPER.readTree("""
                {"title":"x","ingredients":[{"name":"a","amount":"1개","evidence":"SEEN"},{"name":"b","amount":"1개","evidence":"SEEN"}],
                 "steps":[{"text":"s","evidence":"SEEN"}],"confidence":80}""");
        JsonNode est = Json.MAPPER.readTree("""
                {"title":"x","ingredients":[{"name":"a","amount":"1개","evidence":"ESTIMATED"},{"name":"b","amount":"1개","evidence":"ESTIMATED"}],
                 "steps":[{"text":"s","evidence":"SEEN"}],"confidence":80}""");
        int high = DraftBuilder.confidence(DraftBuilder.build(seen, "t", 0, false, ExtractDtos.PHOTO_EVIDENCE), 90);
        int low = DraftBuilder.confidence(DraftBuilder.build(est, "t", 0, false, ExtractDtos.PHOTO_EVIDENCE), 90);
        int unsure = DraftBuilder.confidence(DraftBuilder.build(seen, "t", 0, false, ExtractDtos.PHOTO_EVIDENCE), 30);
        assertThat(high).isGreaterThan(low);
        assertThat(high).isGreaterThan(unsure);
    }

    @Test
    void 영상_형식_판별() {
        byte[] mp4 = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 0, 0};
        byte[] mov = {0, 0, 0, 0x14, 'f', 't', 'y', 'p', 'q', 't', ' ', ' ', 0, 0, 0, 0};
        byte[] heic = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c', 0, 0, 0, 0};
        byte[] webm = {0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 0, 0, 0, 0};
        byte[] jpg = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0, 0, 0, 0, 0};
        assertThat(RecipeExtractService.isVideo(mp4)).isTrue();
        assertThat(RecipeExtractService.isVideo(mov)).isTrue();
        assertThat(RecipeExtractService.isVideo(webm)).isTrue();
        assertThat(RecipeExtractService.isVideo(heic)).isFalse();
        assertThat(RecipeExtractService.isVideo(jpg)).isFalse();
    }

    @Test
    void 같은_요리_이름_판별() {
        assertThat(RecipeExtractService.sameDish("김치찌개", "돼지고기 김치찌개")).isTrue();
        assertThat(RecipeExtractService.sameDish("된장찌개", "차돌 된장 찌개")).isTrue();
        assertThat(RecipeExtractService.sameDish("김치찌개", "김치전")).isFalse();
        assertThat(RecipeExtractService.sameDish("x", "x")).isFalse();
    }

    @Test
    void 사진_종류는_사용자가_고른_방식을_따른다() throws Exception {
        JsonNode written = Json.MAPPER.readTree("{\"kind\":\"WRITTEN\",\"writtenText\":\"두부 1모\"}");
        JsonNode dish = Json.MAPPER.readTree("{\"kind\":\"DISH\",\"writtenText\":\"\"}");
        JsonNode notFood = Json.MAPPER.readTree("{\"kind\":\"NOT_FOOD\",\"writtenText\":\"\"}");
        assertThat(RecipeExtractService.kindOf(written, "AUTO")).isEqualTo("WRITTEN");
        assertThat(RecipeExtractService.kindOf(written, "DISH")).isEqualTo("DISH");
        assertThat(RecipeExtractService.kindOf(dish, "WRITTEN")).isEqualTo("DISH");   // 글이 하나도 없으면 고른 방식보다 사진을 믿는다
        assertThat(RecipeExtractService.kindOf(notFood, "DISH")).isEqualTo("NOT_FOOD");
        assertThat(RecipeExtractService.kindOf(Json.MAPPER.readTree("{\"kind\":\"??\"}"), "AUTO")).isEqualTo("DISH");
    }

    @Test
    void 받아_적은_글_읽기() throws Exception {
        JsonNode n = Json.MAPPER.readTree("""
                {"language":"korean","text":"전체","segments":[{"start":3.2,"end":5,"text":" 양파 반 개를 채 썰어요 "},{"start":65,"end":70,"text":"간장 두 큰술"}]}""");
        Transcriber.Transcript t = Transcriber.parse(n);
        assertThat(t.segments()).hasSize(2);
        assertThat(Transcriber.asText(t, 10_000)).isEqualTo("[0:03] 양파 반 개를 채 썰어요\n[1:05] 간장 두 큰술\n");
        assertThat(Transcriber.parse(Json.MAPPER.readTree("{\"text\":\"구간 없음\"}")).segments()).hasSize(1);
        assertThat(Transcriber.asText(t, 20)).contains("생략");
    }

    @Test
    void 영상_공유_링크_알아보기() {
        assertThat(VideoLink.parse("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s").canonicalUrl()).isEqualTo("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
        assertThat(VideoLink.parse("https://youtu.be/dQw4w9WgXcQ?si=abc").id()).isEqualTo("dQw4w9WgXcQ");
        assertThat(VideoLink.parse("https://m.youtube.com/shorts/dQw4w9WgXcQ").platform()).isEqualTo("YOUTUBE");
        assertThat(VideoLink.parse("https://www.tiktok.com/@cook/video/7312345678901234567?lang=ko").id()).isEqualTo("7312345678901234567");
        assertThat(VideoLink.parse("https://vm.tiktok.com/ZMabc123/").platform()).isEqualTo("TIKTOK");
        assertThat(VideoLink.parse("https://www.instagram.com/reel/C1a2b3c4d5/?igsh=x").canonicalUrl()).isEqualTo("https://www.instagram.com/reel/C1a2b3c4d5/");
        assertThat(VideoLink.parse("https://blog.example.com/recipe/123")).isNull();
        assertThat(VideoLink.parse("https://www.youtube.com/watch?v=short")).isNull();
        assertThat(VideoLink.parse("javascript:alert(1)")).isNull();
        assertThat(VideoLink.parse("https://evil.com/www.youtube.com/watch?v=dQw4w9WgXcQ")).isNull();
    }

    @Test
    void 설명란에서_레시피_페이지_링크만_고른다() {
        String desc = """
                오늘은 김치찌개! 자세한 레시피 👉 https://blog.example.com/kimchi-stew.
                구독 https://www.youtube.com/@chan  인스타 https://instagram.com/x
                도구 구매 https://link.coupang.com/a/abc · https://bit.ly/xyz
                영문 레시피 (https://recipes.example.org/kimchi)""";
        assertThat(VideoLink.recipeLinks(desc, 3)).containsExactly("https://blog.example.com/kimchi-stew", "https://recipes.example.org/kimchi");
        assertThat(VideoLink.recipeLinks(null, 3)).isEmpty();
        assertThat(VideoLink.thumbnailHostAllowed("https://i.ytimg.com/vi/x/hqdefault.jpg")).isTrue();
        assertThat(VideoLink.thumbnailHostAllowed("https://p16-sign.tiktokcdn-us.com/x.jpeg")).isTrue();
        assertThat(VideoLink.thumbnailHostAllowed("https://evil.example.com/x.jpg")).isFalse();
        assertThat(VideoLink.thumbnailHostAllowed("http://169.254.169.254/latest")).isFalse();
    }

    @Test
    void 영상_길이와_캡션_첫줄() {
        assertThat(LinkMetadata.isoSeconds("PT1H2M3S")).isEqualTo(3723);
        assertThat(LinkMetadata.isoSeconds("PT45S")).isEqualTo(45);
        assertThat(LinkMetadata.isoSeconds("bogus")).isZero();
        assertThat(LinkMetadata.firstLine("  초간단 계란말이\n#계란 #반찬")).isEqualTo("초간단 계란말이");
    }

    @Test
    void 설명란_근거는_링크에서만_쓴다() throws Exception {
        JsonNode n = Json.MAPPER.readTree("""
                {"title":"t","ingredients":[{"name":"a","amount":"1개","evidence":"DESCRIPTION"}],"steps":[{"text":"s","evidence":"DESCRIPTION"}],"confidence":70}""");
        assertThat(DraftBuilder.build(n, "t", 0, false, ExtractDtos.LINK_EVIDENCE).ingredients().get(0).evidence()).isEqualTo("DESCRIPTION");
        assertThat(DraftBuilder.build(n, "t", 0, false, ExtractDtos.PHOTO_EVIDENCE).ingredients().get(0).evidence()).isEqualTo("ESTIMATED");
    }

    @Test
    void 유튜브_중간_장면은_올바른_영상_id_일_때만_찾고_받아쓰기에_요리_낱말_힌트를_준다() {
        LinkMetadata links = new LinkMetadata("", "", "v23.0");
        // 영상 id 가 아니면 이미지 서버에 묻지 않는다(주소 조작 방지)
        assertThat(links.youtubeMiddleFrames(null)).isEmpty();
        assertThat(links.youtubeMiddleFrames("../../evil")).isEmpty();
        assertThat(links.youtubeMiddleFrames("abc")).isEmpty();
        assertThat(Transcriber.HINT).contains("큰술", "종이컵", "국간장", "중약불");
    }
}
