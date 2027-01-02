package com.sotdam.api.play;

import com.sotdam.api.pantry.CookableLimiter;
import com.sotdam.api.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 놀이방(로그인 없이) */
@RestController
@RequestMapping("/api/v1/play")
public class PlayRoomController {
    private final PlayRoom room;
    // 수만 세는 알림이 많아도 결과 저장이 막히지 않게 따로 센다
    private final CookableLimiter limiter = new CookableLimiter(120, "놀이 기록은"), counts = new CookableLimiter(240, "놀이 기록은");

    public PlayRoomController(PlayRoom room) { this.room = room; }

    public record Event(String game, String event, String id) {}
    public record Guest(String guest) {}
    public record Report(String guest, String ingredient) {}

    private static Long uid() { return CurrentUser.idOptional().orElse(null); }
    private void limit(HttpServletRequest req) { limit(limiter, req); }
    private void limit(CookableLimiter x, HttpServletRequest req) { x.check(uid() != null ? "u:" + uid() : "ip:" + req.getRemoteAddr()); }

    @GetMapping("/today")
    public PlayRoom.Today today(@RequestParam(required = false) String guest) { return room.today(uid(), guest); }

    /** 한 판에 쓸 요리 사실 모두(규칙과 섞기는 화면에서). 못 먹는 재료가 든 요리는 빠져 있다 */
    @GetMapping("/dishes")
    public List<PlayRoom.Dish> dishes(@RequestParam(required = false) String guest, @RequestParam(required = false) Long recipe) {
        return room.dishes(uid(), guest).stream().filter(d -> recipe == null || d.recipeId() == recipe).toList();
    }

    @PostMapping("/{game}/results")
    public PlayRoom.Saved finish(@PathVariable String game, @RequestBody PlayRoom.Done b, HttpServletRequest req) { limit(req); return room.finish(uid(), b.guest(), game, b); }

    @PostMapping("/events")
    public ResponseEntity<Void> event(@RequestBody Event b, HttpServletRequest req) { limit(counts, req); room.event(b.game(), b.event(), b.id()); return ResponseEntity.noContent().build(); }

    @PostMapping("/merge-guest")
    public PlayRoom.Today merge(@RequestBody Guest b) { room.merge(CurrentUser.id(), b.guest()); return room.today(CurrentUser.id(), null); }

    @PostMapping("/contents/{code}/reports")
    public ResponseEntity<Void> report(@PathVariable String code, @RequestBody Report b, HttpServletRequest req) { limit(req); room.report(uid(), b.guest(), code, b.ingredient()); return ResponseEntity.noContent().build(); }

    @GetMapping("/record")
    public PlayRoom.Record record(@RequestParam(required = false) String guest) { return room.record(uid(), guest); }
}
