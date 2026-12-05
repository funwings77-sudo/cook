package com.sotdam.api.discovery;

import com.sotdam.api.discovery.DiscoveryDtos.RankingEntry;
import com.sotdam.api.recipe.Engagement;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 주간·월간 인기 랭킹. 참여 점수(저장 시점에 정책 가중치·부정 방지 규칙을 적용한 points — 요리 완료가 가장 큼)를 기간별로 합산하고,
 * 바로 앞 같은 길이 기간의 순위와 비교해 변화(delta)를 낸다. 지난 기간에 없던 레시피는 delta=null(새로 진입).
 */
@Service
public class RankingService {
    public interface Points extends Repository<Engagement, Long> {
        @Query("select e.recipeId, sum(e.points) from Engagement e where e.occurredAt >= :from and e.occurredAt < :to and e.points > 0 group by e.recipeId")
        List<Object[]> pointsBetween(Instant from, Instant to);
    }

    private final Points points;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;

    public RankingService(Points points, RecipeRepository recipes, RecipeMapper mapper, UserRepository users) {
        this.points = points;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<RankingEntry> ranking(String period, String category, int size, Long viewerId) {
        int n = Math.min(Math.max(size, 1), 50);
        Duration len = "MONTH".equalsIgnoreCase(period) ? Duration.ofDays(30) : Duration.ofDays(7);
        Instant now = Instant.now();
        boolean adult = viewerId != null && users.findById(viewerId).map(u -> u.isAdultVerified()).orElse(false);
        Map<Long, Recipe> cache = new HashMap<>();
        List<Long> current = ranked(now.minus(len), now, category, adult, cache);
        List<Long> previous = ranked(now.minus(len).minus(len), now.minus(len), category, adult, cache);
        List<RankingEntry> out = new ArrayList<>();
        for (int i = 0; i < Math.min(n, current.size()); i++) {
            long id = current.get(i);
            int prev = previous.indexOf(id);
            out.add(new RankingEntry(i + 1, prev < 0 ? null : prev - i, mapper.card(cache.get(id), null)));
        }
        return out;
    }

    /** 기간 안 점수 순 레시피 id(공개·분류·성인 필터 적용, 동점은 id 순) */
    private List<Long> ranked(Instant from, Instant to, String category, boolean adult, Map<Long, Recipe> cache) {
        record Row(long id, long pts) {}
        List<Row> rows = new ArrayList<>();
        for (Object[] o : points.pointsBetween(from, to)) {
            long id = ((Number) o[0]).longValue();
            long pts = ((Number) o[1]).longValue();
            Recipe r = cache.computeIfAbsent(id, k -> recipes.findById(k).orElse(null));
            if (r == null || !"PUBLISHED".equals(r.getStatus())) continue;
            if (!adult && r.isAdultOnly()) continue;
            if (category != null && !category.isBlank() && !category.equals(r.getCategory())) continue;
            rows.add(new Row(id, pts));
        }
        rows.sort((a, b) -> a.pts() != b.pts() ? Long.compare(b.pts(), a.pts()) : Long.compare(a.id(), b.id()));
        return rows.stream().map(Row::id).toList();
    }
}
