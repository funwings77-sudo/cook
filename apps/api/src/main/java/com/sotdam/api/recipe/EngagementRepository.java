package com.sotdam.api.recipe;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface EngagementRepository extends JpaRepository<Engagement, Long> {
    long countByUserIdAndRecipeIdAndEventTypeAndOccurredAtAfter(Long userId, Long recipeId, String type, Instant after);
    boolean existsByUserIdAndRecipeIdAndEventType(Long userId, Long recipeId, String type);
    Optional<Engagement> findFirstByUserIdAndRecipeIdAndEventTypeOrderByOccurredAtDesc(Long userId, Long recipeId, String type);
    Optional<Engagement> findFirstByUserIdAndEventTypeInOrderByOccurredAtDesc(Long userId, List<String> types);

    @Query("select coalesce(sum(e.points), 0) from Engagement e where e.userId = :userId and e.occurredAt > :after")
    long pointsSince(Long userId, Instant after);

    /** 월별 [userId, recipeId, creatorId, points] — 사용자 중심 배분 입력 */
    @Query("select e.userId, e.recipeId, e.creatorId, sum(e.points) from Engagement e where e.ym = :ym and e.points > 0 group by e.userId, e.recipeId, e.creatorId")
    List<Object[]> pointsByUserRecipe(String ym);

    @Query("select count(distinct e.userId) from Engagement e where e.ym = :ym")
    long activeUsers(String ym);

    @Query("select e.eventType, count(e) from Engagement e where e.creatorId = :creatorId and e.ym = :ym group by e.eventType")
    List<Object[]> countsForCreator(Long creatorId, String ym);

    @Query("select e.recipeId, sum(e.points) from Engagement e where e.creatorId = :creatorId and e.ym = :ym group by e.recipeId order by sum(e.points) desc")
    List<Object[]> topRecipes(Long creatorId, String ym);
}
