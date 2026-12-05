package com.sotdam.api.live;

import com.sotdam.api.payment.PaymentService;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.security.CurrentUser;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;

/** A1 라이브 강좌 — 공개 조회 · 참석 신청 · 입장 · 스튜디오 · 마스터 */
@RestController
@RequestMapping("/api/v1")
public class LiveController {
    private static final Logger log = LoggerFactory.getLogger(LiveController.class);

    private final LiveService service;
    private final PaymentService payments;

    public LiveController(LiveService service, PaymentService payments) {
        this.service = service;
        this.payments = payments;
    }

    @GetMapping("/lives")
    public RecipeService.PageResult<LiveService.LiveView> list(@RequestParam(required = false) String status, @RequestParam(required = false) Long classId,
                                                               @RequestParam(defaultValue = "0") int page) {
        return service.list(status, classId, page, CurrentUser.idOptional().orElse(null));
    }

    @GetMapping("/lives/{id}")
    public LiveService.LiveView get(@PathVariable long id) { return service.get(id, CurrentUser.idOptional().orElse(null)); }

    @PostMapping("/lives/{id}/rsvp")
    public LiveService.LiveView rsvp(@PathVariable long id) { return service.rsvp(id, CurrentUser.id()); }

    @DeleteMapping("/lives/{id}/rsvp")
    public LiveService.LiveView cancelRsvp(@PathVariable long id) { return service.cancelRsvp(id, CurrentUser.id()); }

    @GetMapping("/lives/{id}/join")
    public LiveService.JoinView join(@PathVariable long id) { return service.join(id, CurrentUser.id(), Instant.now()); }

    @GetMapping("/me/lives")
    public List<LiveService.LiveView> mine() { return service.mine(CurrentUser.id()); }

    // ───────── 스튜디오 ─────────

    @GetMapping("/studio/lives")
    public List<LiveService.LiveView> studio() { return service.studioList(CurrentUser.id()); }

    @PostMapping("/studio/lives")
    public LiveService.LiveView create(@RequestBody LiveService.LiveInput in) { return service.save(CurrentUser.id(), null, in); }

    @PutMapping("/studio/lives/{id}")
    public LiveService.LiveView update(@PathVariable long id, @RequestBody LiveService.LiveInput in) { return service.save(CurrentUser.id(), id, in); }

    /** 취소 → 참석자 알림 + 결제한 사람 전액 환불(결제 취소 흐름 재사용) */
    @PostMapping("/studio/lives/{id}/cancel")
    public LiveService.LiveView cancel(@PathVariable long id) {
        long uid = CurrentUser.id();
        for (String orderNo : service.cancel(uid, id)) {
            try { payments.cancel(orderNo, "라이브 취소 환불"); }
            catch (RuntimeException e) { log.error("라이브 취소 환불 실패 — 운영자 확인 필요 orderNo={}", orderNo, e); }
        }
        return service.get(id, uid);
    }

    public record ReplayBody(Long lessonId, String replayUrl) {}

    @PostMapping("/studio/lives/{id}/replay")
    public LiveService.LiveView replay(@PathVariable long id, @RequestBody ReplayBody b) {
        return service.replay(CurrentUser.id(), id, b == null ? null : b.lessonId(), b == null ? null : b.replayUrl());
    }

    @GetMapping("/studio/lives/{id}/attendees")
    public List<LiveService.Attendee> attendees(@PathVariable long id) { return service.attendees(CurrentUser.id(), id, false); }

    // ───────── 마스터 ─────────

    @GetMapping("/master/lives")
    public List<LiveService.LiveView> master() { return service.masterList(); }

    /** 5분마다: 30분 안에 시작하는 라이브의 참석자에게 LIVE_STARTING(라이브당 한 번) */
    @Scheduled(fixedDelay = 5 * 60 * 1000L, initialDelay = 2 * 60 * 1000L)
    public void startingSoon() {
        try { service.notifyStarting(Instant.now()); } catch (RuntimeException e) { log.error("라이브 시작 알림 오류", e); }
    }
}
