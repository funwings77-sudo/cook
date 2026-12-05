package com.sotdam.api.course;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/classes")
public class ClassController {
    public record ClassView(long id, String title, String coverUrl, RecipeDtos.CreatorSummary creator, int lessons, int minutes,
                            long priceKrw, String level, boolean includedInMaster, String summary) {}

    private final ClassCourseRepository repo;
    private final ClassWatch.Repo watches;
    private final RecipeMapper mapper;
    private final EntitlementService entitlements;
    private final PurchaseRepository purchases;
    private final LessonService lessonService;

    public ClassController(ClassCourseRepository repo, ClassWatch.Repo watches, RecipeMapper mapper, EntitlementService entitlements, PurchaseRepository purchases, LessonService lessonService) {
        this.lessonService = lessonService;
        this.repo = repo;
        this.watches = watches;
        this.mapper = mapper;
        this.entitlements = entitlements;
        this.purchases = purchases;
    }

    public ClassView view(ClassCourse c) {
        return new ClassView(c.getId(), c.getTitle(), c.getCoverUrl(), mapper.creator(c.getCreatorId()), c.getLessons(), c.getTotalMinutes(),
                c.getPriceKrw(), c.getDifficulty(), c.isIncludedInMaster(), c.getSummary());
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ClassView> list() { return repo.findByActiveTrueOrderByIdDesc().stream().map(this::view).toList(); }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ClassView get(@PathVariable long id) { return view(repo.findById(id).filter(ClassCourse::isActive).orElseThrow(() -> ApiException.notFound("클래스"))); }

    @GetMapping("/{id}/lessons")
    public LessonService.Lessons lessons(@PathVariable long id) { return lessonService.list(id, CurrentUser.idOptional().orElse(null)); }

    @GetMapping("/{id}/lessons/{lessonId}/play")
    public LessonService.Playback play(@PathVariable long id, @PathVariable long lessonId) {
        return lessonService.play(id, lessonId, CurrentUser.idOptional().orElse(null));
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.team.Team.Watches teamWatches;
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.team.TeamAccess teamAccess;

    /** 팀원의 시청 분(클래스 월 시청 분은 전체 길이를 넘지 않음) — 그 달 팀 이용권 매출의 TEAM_POOL 배분 근거 */
    private void teamWatch(com.sotdam.api.team.Team team, ClassCourse c, long uid, int reported) {
        int minutes = Math.max(0, Math.min(reported, 30));
        String ym = Months.currentYm();
        long already = teamWatches.minutesFor(uid, c.getId(), ym);
        minutes = (int) Math.min(minutes, Math.max(0, c.getTotalMinutes() - already));
        if (minutes <= 0 || uid == c.getCreatorId()) return;
        var w = new com.sotdam.api.team.Team.Watch();
        w.setTeamId(team.getId()); w.setUserId(uid); w.setClassId(c.getId()); w.setCreatorId(c.getCreatorId()); w.setMinutes(minutes); w.setYm(ym);
        teamWatches.save(w);
    }

    public record WatchBody(int minutes) {}

    /** 시청 기록(1~30분 단위로 보고). 마스터 패스 포함 클래스만 클래스 풀에 반영. 한 클래스 월 시청 분은 전체 길이를 넘지 않는다. */
    @PostMapping("/{id}/watch")
    @Transactional
    public ResponseEntity<Void> watch(@PathVariable long id, @RequestBody WatchBody b) {
        long uid = CurrentUser.id();
        ClassCourse c = repo.findById(id).orElseThrow(() -> ApiException.notFound("클래스"));
        boolean master = c.isIncludedInMaster() && entitlements.classIncluded(uid);
        boolean bought = purchases.existsByUserIdAndKindAndTargetIdAndRefundedFalse(uid, "CLASS", id);
        var team = master || bought || !c.isIncludedInMaster() ? java.util.Optional.<com.sotdam.api.team.Team>empty() : teamAccess.activeTeamOf(uid);
        if (!master && !bought && team.isEmpty()) throw ApiException.planRequired();
        if (team.isPresent()) { teamWatch(team.get(), c, uid, b.minutes()); return ResponseEntity.noContent().build(); } // v3 팀 이용권 → TEAM_POOL
        if (!master) return ResponseEntity.noContent().build(); // 단품 수강은 풀 배분 대상 아님(이미 판매 수익 70%)
        int minutes = Math.max(0, Math.min(b.minutes(), 30));
        String ym = Months.currentYm();
        long already = watches.minutesFor(uid, id, ym);
        minutes = (int) Math.min(minutes, Math.max(0, c.getTotalMinutes() - already));
        if (minutes > 0 && uid != c.getCreatorId()) {
            ClassWatch w = new ClassWatch();
            w.setUserId(uid); w.setClassId(id); w.setCreatorId(c.getCreatorId()); w.setMinutes(minutes); w.setYm(ym);
            watches.save(w);
        }
        return ResponseEntity.noContent().build();
    }
}
