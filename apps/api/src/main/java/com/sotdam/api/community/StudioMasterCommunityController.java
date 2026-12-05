package com.sotdam.api.community;

import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.web.bind.annotation.*;

/** 스튜디오(크리에이터): 요리 후기 모아보기·전문가 상담 대기 / 마스터: 신고 처리 — 경로 권한은 SecurityConfig(/studio/**, /master/**) */
@RestController
@RequestMapping("/api/v1")
public class StudioMasterCommunityController {
    private final CookReviewService cooks;
    private final CommunityService community;
    private final ReportService reports;

    public StudioMasterCommunityController(CookReviewService cooks, CommunityService community, ReportService reports) {
        this.cooks = cooks;
        this.community = community;
        this.reports = reports;
    }

    @GetMapping("/studio/cooks")
    public RecipeService.PageResult<CookReviewService.StudioCook> studioCooks(@RequestParam(defaultValue = "0") int page) {
        return cooks.forCreator(CurrentUser.id(), page);
    }

    @GetMapping("/studio/expert-questions")
    public List<CommunityService.ThreadView> expertQuestions() { return community.expertQuestions(CurrentUser.id()); }

    @GetMapping("/master/reports")
    public List<ReportService.ReportView> reports(@RequestParam(defaultValue = "OPEN") String status) { return reports.list(status); }

    public record ResolveBody(String action, String note) {}

    @PostMapping("/master/reports/{id}/resolve")
    public ReportService.ReportView resolve(@PathVariable long id, @RequestBody ResolveBody b) {
        return reports.resolve(CurrentUser.id(), id, b.action(), b.note());
    }
}
