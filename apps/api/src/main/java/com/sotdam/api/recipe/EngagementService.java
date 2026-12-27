package com.sotdam.api.recipe;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.RevenuePolicy;
import java.time.Duration;
import java.time.Instant;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 참여 이벤트 기록 — 구독 크리에이터 풀 배분의 근거라서 부정 방지 규칙을 저장 시점에 적용한다.
 *  - QUALIFIED_VIEW: 30초 이상 머문 경우만, 사용자·레시피당 하루 1회
 *  - SAVE: 사용자·레시피당 평생 1회
 *  - COOK_COMPLETE: COOK_START 후 60초 이상 지나야 인정, 사용자·레시피당 하루 2회
 *  - RATE: 4점 이상일 때만 점수(별점 자체는 모두 반영), 사용자·레시피당 1회
 *  - 작성자 본인의 참여는 0점, 사용자당 하루 200점 상한(봇·몰아주기 방지)
 */
@Service
public class EngagementService {
    public static final int DAILY_POINT_CAP = 200;
    public static final long QUALIFIED_DWELL_MS = 30_000;
    public static final Duration MIN_COOK_DURATION = Duration.ofSeconds(60);

    /** 요리 완료(광고 CPCOOK 전환 판정용) */
    public record CookCompleted(long userId, long recipeId, Instant at) {}

    private final EngagementRepository repo;
    private final RecipeRepository recipes;
    private final PolicyService policy;
    private final ApplicationEventPublisher events;

    public EngagementService(EngagementRepository repo, RecipeRepository recipes, PolicyService policy, ApplicationEventPublisher events) {
        this.repo = repo;
        this.recipes = recipes;
        this.policy = policy;
        this.events = events;
    }

    /** 후기를 지우면 그 사람의 별점도 평균에서 뺀다. 기록은 남겨 점수를 다시 받지 못하게 한다 */
    @Transactional
    public void clearRating(long userId, long recipeId) {
        repo.findFirstByUserIdAndRecipeIdAndEventTypeOrderByOccurredAtDesc(userId, recipeId, "RATE").filter(e -> e.getRating() != null).ifPresent(e ->
                recipes.findById(recipeId).ifPresent(r -> {
                    r.setRatingSum(Math.max(0, r.getRatingSum() - e.getRating()));
                    r.setRatingCount(Math.max(0, r.getRatingCount() - 1));
                    e.setRating(null);
                }));
    }

    @Transactional
    public void record(long userId, long recipeId, String type, Long dwellMs, Integer rating, Integer step) {
        Recipe r = recipes.findById(recipeId).orElseThrow(() -> ApiException.notFound("레시피"));
        if (!"PUBLISHED".equals(r.getStatus())) return;
        RevenuePolicy p = policy.current();
        Instant now = Instant.now();
        Instant dayStart = Months.startOfDay(Months.today());
        int points;
        switch (type) {
            case "QUALIFIED_VIEW" -> {
                if (dwellMs == null || dwellMs < QUALIFIED_DWELL_MS) return;
                if (repo.countByUserIdAndRecipeIdAndEventTypeAndOccurredAtAfter(userId, recipeId, type, dayStart) > 0) return;
                points = p.pointsFor(type);
            }
            case "SAVE" -> {
                if (repo.existsByUserIdAndRecipeIdAndEventType(userId, recipeId, type)) return;
                points = p.pointsFor(type);
            }
            case "COOK_START" -> points = 0;
            case "COOK_COMPLETE" -> {
                var start = repo.findFirstByUserIdAndRecipeIdAndEventTypeOrderByOccurredAtDesc(userId, recipeId, "COOK_START");
                boolean longEnough = start.isPresent() && Duration.between(start.get().getOccurredAt(), now).compareTo(MIN_COOK_DURATION) >= 0;
                long todayCount = repo.countByUserIdAndRecipeIdAndEventTypeAndOccurredAtAfter(userId, recipeId, type, dayStart);
                points = longEnough && todayCount < 2 ? p.pointsFor(type) : 0;
                if (points > 0) {
                    r.setCookCount(r.getCookCount() + 1);
                    events.publishEvent(new CookCompleted(userId, recipeId, now));
                }
            }
            case "RATE" -> {
                if (rating == null || rating < 1 || rating > 5) throw ApiException.invalid("별점은 1~5점이에요");
                var prev = repo.findFirstByUserIdAndRecipeIdAndEventTypeOrderByOccurredAtDesc(userId, recipeId, type);
                if (prev.isPresent()) { // 별점 수정: 평균만 고치고 점수는 다시 주지 않는다
                    Integer old = prev.get().getRating(); // null = 후기를 지우며 별점도 거둔 것
                    r.setRatingSum(r.getRatingSum() - (old == null ? 0 : old) + rating);
                    if (old == null) r.setRatingCount(r.getRatingCount() + 1);
                    prev.get().setRating(rating);
                    return;
                }
                r.setRatingSum(r.getRatingSum() + rating);
                r.setRatingCount(r.getRatingCount() + 1);
                points = rating >= 4 ? p.pointsFor(type) : 0;
            }
            default -> throw ApiException.invalid("알 수 없는 이벤트예요: " + type);
        }
        if (userId == r.getCreatorId()) points = 0; // 셀프 참여는 배분에서 제외
        if (r.isPublicSource()) points = 0; // v6 공개 레시피(시스템 계정)는 크리에이터 풀 배분 대상이 아니다
        long today = repo.pointsSince(userId, dayStart);
        if (today + points > DAILY_POINT_CAP) points = (int) Math.max(0, DAILY_POINT_CAP - today);

        Engagement e = new Engagement();
        e.setUserId(userId); e.setRecipeId(recipeId); e.setCreatorId(r.getCreatorId());
        e.setEventType(type); e.setPoints(points); e.setRating(rating); e.setStepNo(step);
        e.setYm(Months.ym(now)); e.setOccurredAt(now);
        repo.save(e);
    }
}
