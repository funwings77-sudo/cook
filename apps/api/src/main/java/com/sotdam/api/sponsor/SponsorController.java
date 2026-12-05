package com.sotdam.api.sponsor;

import com.sotdam.api.common.Months;
import com.sotdam.api.market.V4;
import com.sotdam.api.payment.PaymentService;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.security.CurrentUser;
import java.time.LocalDate;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

/** A3 브랜드 협찬 — 스튜디오(사업자·크리에이터) · 마스터 · 기한 초과 환불 */
@RestController
@RequestMapping("/api/v1")
public class SponsorController {
    private static final Logger log = LoggerFactory.getLogger(SponsorController.class);

    private final SponsorService service;
    private final PaymentService payments;

    public SponsorController(SponsorService service, PaymentService payments) {
        this.service = service;
        this.payments = payments;
    }

    // 사업자
    @GetMapping("/studio/briefs")
    public List<SponsorService.BriefView> briefs() { return service.studioBriefs(CurrentUser.id()); }

    @PostMapping("/studio/briefs")
    public SponsorService.BriefView create(@RequestBody SponsorService.BriefInput in) { return service.create(CurrentUser.id(), in); }

    @PostMapping("/studio/briefs/{id}/close")
    public SponsorService.BriefView close(@PathVariable long id) { return service.close(CurrentUser.id(), id); }

    @GetMapping("/studio/briefs/{id}/applications")
    public List<SponsorService.ApplicationView> applications(@PathVariable long id) { return service.applications(CurrentUser.id(), id); }

    /** 수락은 저장한 뒤 402 PAYMENT_REQUIRED → checkout {kind:"SPONSORSHIP", applicationId} */
    @PostMapping("/studio/sponsor-applications/{id}/accept")
    public SponsorService.ApplicationView accept(@PathVariable long id) {
        var a = service.accept(CurrentUser.id(), id);
        throw V4.paymentRequired("협찬비 " + a.brief().feeKrw() + "원을 결제하면 수락이 확정돼요(결제 종류 SPONSORSHIP, applicationId " + id + ")");
    }

    @PostMapping("/studio/sponsor-applications/{id}/reject")
    public SponsorService.ApplicationView reject(@PathVariable long id) { return service.reject(CurrentUser.id(), id); }

    // 크리에이터
    @GetMapping("/studio/brief-market")
    public RecipeService.PageResult<SponsorService.BriefView> market(@RequestParam(required = false) String category, @RequestParam(defaultValue = "0") int page) {
        return service.market(CurrentUser.id(), category, page);
    }

    @PostMapping("/studio/briefs/{id}/apply")
    public SponsorService.ApplicationView apply(@PathVariable long id, @RequestBody SponsorService.ApplyInput in) { return service.apply(CurrentUser.id(), id, in); }

    @GetMapping("/studio/my-sponsorships")
    public List<SponsorService.ApplicationView> mine() { return service.mine(CurrentUser.id()); }

    public record DeliverBody(Long recipeId) {}

    @PostMapping("/studio/my-sponsorships/{id}/deliver")
    public SponsorService.ApplicationView deliver(@PathVariable long id, @RequestBody DeliverBody b) {
        return service.deliver(CurrentUser.id(), id, b == null ? null : b.recipeId());
    }

    // 마스터
    @GetMapping("/master/sponsorships")
    public List<SponsorService.ApplicationView> master() { return service.masterList(); }

    /** 매일 04:10(KST): 제출 기한이 지난 미제출 협찬을 결제 취소 흐름으로 환불(REFUND). 돌려준 값 = 환불 건수 */
    public int refundOverdue(LocalDate today) {
        int n = 0;
        for (String orderNo : service.overdue(today)) {
            try { payments.cancel(orderNo, "제출 기한까지 협찬 레시피가 없어 환불"); n++; }
            catch (RuntimeException e) { log.error("협찬 환불 실패 — 운영자 확인 필요 orderNo={}", orderNo, e); }
        }
        return n;
    }

    @Scheduled(cron = "0 10 4 * * *", zone = "Asia/Seoul")
    public void scheduledRefunds() { refundOverdue(Months.today()); }
}
