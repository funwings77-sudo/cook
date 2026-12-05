package com.sotdam.api.tester;

import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

/** A4 체험단 · 상품 리뷰 */
@RestController
@RequestMapping("/api/v1")
public class TesterController {
    private static final Logger log = LoggerFactory.getLogger(TesterController.class);
    private final TesterService service;

    public TesterController(TesterService service) { this.service = service; }

    @GetMapping("/tester-campaigns")
    public RecipeService.PageResult<TesterService.CampaignView> list(@RequestParam(defaultValue = "0") int page) {
        return service.list(page, CurrentUser.idOptional().orElse(null));
    }

    @GetMapping("/tester-campaigns/{id}")
    public TesterService.CampaignView get(@PathVariable long id) { return service.get(id, CurrentUser.idOptional().orElse(null)); }

    public record ApplyBody(List<String> answers) {}

    @PostMapping("/tester-campaigns/{id}/apply")
    public TesterService.ApplicationView apply(@PathVariable long id, @RequestBody ApplyBody b) {
        return service.apply(id, CurrentUser.id(), b == null ? null : b.answers());
    }

    @GetMapping("/me/tester-applications")
    public List<TesterService.ApplicationView> mine() { return service.mine(CurrentUser.id()); }

    @PutMapping("/me/tester-applications/{id}/shipping")
    public TesterService.ApplicationView shipping(@PathVariable long id, @RequestBody TesterService.Shipping b) { return service.shipping(id, CurrentUser.id(), b); }

    @PostMapping("/me/tester-applications/{id}/review")
    public TesterService.ReviewView testerReview(@PathVariable long id, @RequestBody TesterService.ReviewInput b) { return service.testerReview(id, CurrentUser.id(), b); }

    @GetMapping("/products/{productId}/reviews")
    public RecipeService.PageResult<TesterService.ReviewView> reviews(@PathVariable long productId, @RequestParam(defaultValue = "0") int page) {
        return service.reviews(productId, page);
    }

    @PostMapping("/products/{productId}/reviews")
    public TesterService.ReviewView review(@PathVariable long productId, @RequestBody TesterService.ReviewInput b) {
        return service.buyerReview(productId, CurrentUser.id(), b);
    }

    // 스튜디오
    @GetMapping("/studio/tester-campaigns")
    public List<TesterService.CampaignView> studio() { return service.studioList(CurrentUser.id()); }

    @PostMapping("/studio/tester-campaigns")
    public TesterService.CampaignView create(@RequestBody TesterService.CampaignInput in) { return service.create(CurrentUser.id(), in); }

    @GetMapping("/studio/tester-campaigns/{id}/applicants")
    public List<TesterService.ApplicationView> applicants(@PathVariable long id) { return service.applicants(CurrentUser.id(), id); }

    public record SelectBody(List<Long> applicationIds) {}

    @PostMapping("/studio/tester-campaigns/{id}/select")
    public TesterService.CampaignView select(@PathVariable long id, @RequestBody SelectBody b) {
        return service.select(CurrentUser.id(), id, b == null ? null : b.applicationIds());
    }

    // 마스터
    @GetMapping("/master/tester-campaigns")
    public List<TesterService.CampaignView> master() { return service.masterList(); }

    /** 매일 04:30(KST): 리뷰 기한 30일이 지난 체험단의 배송지 삭제 */
    @Scheduled(cron = "0 30 4 * * *", zone = "Asia/Seoul")
    public void purge() {
        try { service.purgeShipping(Months.today()); } catch (RuntimeException e) { log.error("체험단 배송지 삭제 오류"); }
    }
}
