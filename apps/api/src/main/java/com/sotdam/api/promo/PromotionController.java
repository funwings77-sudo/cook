package com.sotdam.api.promo;

import com.sotdam.api.security.CurrentUser;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

/** A2 판촉 쿠폰 — 받기 · 내 쿠폰 · 스튜디오 · 마스터 심사 */
@RestController
@RequestMapping("/api/v1")
public class PromotionController {
    private static final Logger log = LoggerFactory.getLogger(PromotionController.class);
    private final PromotionService service;

    public PromotionController(PromotionService service) { this.service = service; }

    @GetMapping("/promotions")
    public List<PromotionService.PromotionView> list(@RequestParam(required = false) Long productId, @RequestParam(required = false) Long recipeId) {
        return service.list(productId, recipeId, CurrentUser.idOptional().orElse(null));
    }

    @PostMapping("/promotions/{id}/claim")
    public PromotionService.MyCoupon claim(@PathVariable long id) { return service.claim(id, CurrentUser.id()); }

    @GetMapping("/me/coupons")
    public List<PromotionService.MyCoupon> mine(@RequestParam(defaultValue = "USABLE") String status) { return service.myCoupons(CurrentUser.id(), status); }

    @GetMapping("/studio/promotions")
    public List<PromotionService.PromotionView> studio() { return service.studioList(CurrentUser.id()); }

    @PostMapping("/studio/promotions")
    public PromotionService.PromotionView create(@RequestBody PromotionService.PromotionInput in) { return service.create(CurrentUser.id(), in); }

    @PostMapping("/studio/promotions/{id}/pause")
    public PromotionService.PromotionView pause(@PathVariable long id) { return service.pause(CurrentUser.id(), id, true); }

    @PostMapping("/studio/promotions/{id}/resume")
    public PromotionService.PromotionView resume(@PathVariable long id) { return service.pause(CurrentUser.id(), id, false); }

    @GetMapping("/studio/promotions/{id}/report")
    public PromotionService.Report report(@PathVariable long id) { return service.report(CurrentUser.id(), id); }

    @GetMapping("/master/promotions")
    public List<PromotionService.PromotionView> master(@RequestParam(required = false) String status) { return service.masterList(status); }

    @PostMapping("/master/promotions/{id}/approve")
    public PromotionService.PromotionView approve(@PathVariable long id) { return service.review(id, true); }

    @PostMapping("/master/promotions/{id}/reject")
    public PromotionService.PromotionView reject(@PathVariable long id) { return service.review(id, false); }

    /** 1시간마다: 24시간 안에 끝나는 안 쓴 쿠폰 알림 */
    @Scheduled(fixedDelay = 60 * 60 * 1000L, initialDelay = 3 * 60 * 1000L)
    public void expiring() {
        try { service.notifyExpiring(Instant.now()); } catch (RuntimeException e) { log.error("쿠폰 만료 알림 오류", e); }
    }
}
