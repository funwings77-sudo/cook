package com.sotdam.api.recipe;

import com.sotdam.api.ads.AdService;
import com.sotdam.api.ferment.BatchController;
import com.sotdam.api.common.Months;
import com.sotdam.api.security.CurrentUser;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/home")
public class HomeController {
    private final RecipeService recipes;
    private final RecipeRepository recipeRepo;
    private final RecipeMapper mapper;
    private final EngagementRepository engagements;
    private final BatchController.Repo batches;
    private final AdService ads;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.sotdam.api.discovery.SeasonalService seasonalService;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.sotdam.api.discovery.RankingService rankingService;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.sotdam.api.community.FollowService followService; // v3 B2

    public HomeController(RecipeService recipes, RecipeRepository recipeRepo, RecipeMapper mapper, EngagementRepository engagements,
                          BatchController.Repo batches, AdService ads) {
        this.recipes = recipes;
        this.recipeRepo = recipeRepo;
        this.mapper = mapper;
        this.engagements = engagements;
        this.batches = batches;
        this.ads = ads;
    }

    @GetMapping
    @Transactional
    public Map<String, Object> home(@RequestHeader(value = "X-Device-Id", required = false) String deviceId) {
        Long uid = CurrentUser.idOptional().orElse(null);
        Map<String, Object> out = new LinkedHashMap<>();
        int hour = Months.nowKst().getHour();
        String dow = switch (Months.nowKst().getDayOfWeek()) {
            case MONDAY -> "월요일"; case TUESDAY -> "화요일"; case WEDNESDAY -> "수요일"; case THURSDAY -> "목요일";
            case FRIDAY -> "금요일"; case SATURDAY -> "토요일"; default -> "일요일";
        };
        out.put("greeting", dow + " " + (hour < 11 ? "아침" : hour < 16 ? "점심" : "저녁"));

        if (uid != null) {
            // 이어서 하기: 최근 3일 안에 시작하고 아직 완료하지 않은 요리
            engagements.findFirstByUserIdAndEventTypeInOrderByOccurredAtDesc(uid, List.of("COOK_START", "COOK_COMPLETE"))
                    .filter(e -> "COOK_START".equals(e.getEventType()) && e.getOccurredAt().isAfter(Instant.now().minus(Duration.ofDays(3))))
                    .flatMap(e -> recipeRepo.findById(e.getRecipeId()).map(r -> Map.<String, Object>of(
                            "recipe", mapper.card(r, null),
                            "stepDone", e.getStepNo() == null ? 0 : e.getStepNo(),
                            "stepTotal", r.getSteps().size())))
                    .ifPresent(c -> out.put("continueCooking", c));
            batches.findByUserIdOrderByStartedAtDesc(uid).stream().filter(b -> "ACTIVE".equals(b.getStatus())).findFirst()
                    .ifPresent(b -> out.put("continueBatch", BatchController.view(b)));
        }
        out.put("tiles", List.of(
                Map.of("key", "COOKING", "title", "요리", "subtitle", "집밥부터 코스까지"),
                Map.of("key", "BAKING", "title", "빵과 과자", "subtitle", "계산은 앱이"),
                Map.of("key", "FERMENTATION", "title", "발효와 담그기", "subtitle", "날짜는 앱이 기억")));

        List<Object> rec = new ArrayList<>(recipes.search(new RecipeService.Query(null, null, null, null, null, null, "VERIFIED", 0, 6), uid).items());
        // 광고: FREE·비로그인만, 6장당 최대 1개, 3번째 자리
        ads.serve("FEED", null, uid, deviceId).ifPresent(ad -> rec.add(Math.min(2, rec.size()), ad));
        while (rec.size() > 6) rec.removeLast();
        out.put("recommended", rec);
        // v3(B1): 제철 카드 + 이번 주 인기(상위 5)
        if (seasonalService != null) out.put("seasonal", seasonalService.home(uid));
        if (rankingService != null) out.put("ranking", rankingService.ranking("WEEK", null, 5, uid));
        if (followService != null && uid != null) { var f = followService.latestFor(uid, 6); if (!f.isEmpty()) out.put("following", f); } // v3 B2
        return out;
    }
}
