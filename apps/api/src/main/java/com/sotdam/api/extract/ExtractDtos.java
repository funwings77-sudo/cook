package com.sotdam.api.extract;

import com.sotdam.api.discovery.DiscoveryDtos;
import com.sotdam.api.kitchen.RecipeImporter;
import java.util.List;

/**
 * 사진·영상으로 레시피 추출(POST /me/recipes/extract/*)의 응답 모양.
 * 초안(draft)은 기존 가져오기와 같은 Draft — 저장은 POST /me/recipes 그대로. 나머지는 '얼마나 믿을 만한지' 보여 주는 정보다.
 */
public final class ExtractDtos {
    private ExtractDtos() {}

    /**
     * 근거(믿을 만한 순): SPOKEN(영상 속 말) · TEXT(사진 · 자막 · 연결된 레시피 글) · DESCRIPTION(영상 설명란 · 캡션) · SEEN(화면에 보임) · ESTIMATED(보이지 않아 추정)
     */
    public static final List<String> EVIDENCE = List.of("SPOKEN", "TEXT", "DESCRIPTION", "SEEN", "ESTIMATED");
    public static final java.util.Set<String> PHOTO_EVIDENCE = java.util.Set.of("TEXT", "SEEN", "ESTIMATED");
    public static final java.util.Set<String> VIDEO_EVIDENCE = java.util.Set.of("SPOKEN", "TEXT", "SEEN", "ESTIMATED");
    public static final java.util.Set<String> LINK_EVIDENCE = java.util.Set.of("TEXT", "DESCRIPTION", "SEEN", "ESTIMATED");

    /** 요리 이름 후보(확신도 0~100, 높은 순) */
    public record Candidate(String name, int confidence, String reason) {}

    /**
     * draft.ingredients 와 같은 순서·같은 개수. atSecond: 영상에서 처음 넣는 시각(초).
     * matchedSlug · matchedName: 솥담 재료 사전과 이어진 재료(냉장고털기 · 장보기 · 영양 계산에 쓰인다). 없으면 null
     */
    public record IngredientMeta(String name, String evidence, Integer atSecond, String matchedSlug, String matchedName) {
        public IngredientMeta withMatch(String slug, String matched) { return new IngredientMeta(name, evidence, atSecond, slug, matched); }
    }

    /**
     * draft.steps 와 같은 순서·같은 개수. startSecond: 영상에서 이 단계가 시작되는 시각(초).
     * heat: 불 세기(NONE · LOW · MEDIUM_LOW · MEDIUM · MEDIUM_HIGH · HIGH, 모르면 null) · cue: 다 됐는지 보는 기준(없으면 null)
     */
    public record StepMeta(int order, String evidence, Integer startSecond, String heat, String cue) {
        public StepMeta(int order, String evidence, Integer startSecond) { this(order, evidence, startSecond, null, null); }
        public StepMeta withSecond(Integer s) { return new StepMeta(order, evidence, s, heat, cue); }
        public StepMeta withDetail(String h, String c) { return new StepMeta(order, evidence, startSecond, h, c); }
    }

    /**
     * 조리 방식 분석(솥담에 없는 요리 · 정밀 정리 때). style: 한 줄 요약(예: '센 불에 볶은 뒤 자작하게 조림')
     * techniques: 핵심 기법 · heatProfile: 불 조절 흐름 · keyPoints: 맛을 좌우하는 요점 · equipment: 도구
     */
    public record Method(String style, List<String> techniques, String heatProfile, List<String> keyPoints, List<String> equipment) {}

    public record VideoInfo(int durationSeconds, int frames, boolean transcribed) {}

    public record Similar(long id, String slug, String title) {}

    /**
     * kind: DISH(완성 요리) · WRITTEN(손글씨·책·화면 글) · PACKAGE(포장 조리법) · INGREDIENTS(재료만) · VIDEO
     * confidence: 0~100 — 전체 레시피를 얼마나 믿을 수 있는지(AI 자기 평가 + 근거 비율로 보정)
     * canRetryWithHint: 사진이면 요리 이름을 고쳐 다시 만들 수 있다(1시간 안에는 횟수를 세지 않음)
     * novel: 솥담에 같은 요리가 없어 재료 · 조리 방식을 한 번 더 정밀하게 정리했다(method 가 채워진다)
     */
    public record Result(RecipeImporter.Draft draft, String source, String kind, int confidence, List<Candidate> candidates,
                         List<IngredientMeta> ingredientMeta, List<StepMeta> stepMeta, List<String> observations, List<String> tips,
                         List<Similar> similar, List<String> warnings, VideoInfo video, LinkInfo link, boolean canRetryWithHint, boolean counted, int remaining,
                         boolean novel, Method method, NutritionEstimate nutrition) {}

    /**
     * 영양 추정: 솥담 재료 사전의 100g 당 영양 × 초안의 추정 분량으로 계산한다(AI 가 지어낸 숫자가 아니다).
     * perServing: 1인분(인분을 모르면 null) · coverage: 분량을 알고 사전과 이어져 계산에 들어간 재료 비율(0~100)
     * unmatched: 사전에 없어 계산에서 빠진 재료 · allergens: 이어진 재료에서 찾은 알레르기 성분(빠진 재료는 모름)
     * 계산에 들어간 재료가 하나도 없으면 결과 자체가 null.
     */
    public record NutritionEstimate(DiscoveryDtos.Nutrition100g perServing, DiscoveryDtos.Nutrition100g total, int coverage,
                                    List<String> unmatched, List<String> allergens, String source) {}

    /** status: QUEUED · RUNNING · DONE · FAILED. stage: 지금 하는 일(화면에 그대로) · progress: 0~100 */
    public record JobView(String id, String source, String status, String stage, int progress, Result result, String errorCode, String errorMessage) {}

    public record PhotoBody(List<String> uploadIds, String dishHint, String mode) {}

    public record LinkBody(String url, String dishHint) {}

    /** 브라우저(기기 안 Whisper)가 받아 적은 영상 속 말 */
    public record TranscriptBody(List<TranscriptSegment> segments, Double durationSeconds, String dishHint) {}
    public record TranscriptSegment(Double start, Double end, String text) {}

    /** 링크로 읽은 영상 정보(platform: YOUTUBE · TIKTOK · INSTAGRAM). 설명란 · 연결된 레시피 페이지를 읽었는지 */
    public record LinkInfo(String platform, String url, boolean description, String linkedRecipeUrl, boolean thumbnail) {}
}
