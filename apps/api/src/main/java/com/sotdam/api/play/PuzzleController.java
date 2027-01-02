package com.sotdam.api.play;

import com.sotdam.api.pantry.CookableLimiter;
import com.sotdam.api.security.CurrentUser;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 오늘의 한 솥(로그인 없이) · 세계 한 솥 여권 · 우리 동네 재료로 바꾸기 */
@RestController
@RequestMapping("/api/v1")
public class PuzzleController {
    private final PuzzleService service;
    private final PassportService passport;
    private final LocalSwaps swaps;
    /** 기록을 마구 만드는 것을 막는다. 같은 와이파이의 여러 사람을 생각해 넉넉히 */
    private final CookableLimiter limiter = new CookableLimiter(120, "문제 풀기는");

    private final CookableLimiter talkLimiter = new CookableLimiter(6, "한 줄 쓰기는");
    private final PlayExtras extras;

    public PuzzleController(PuzzleService service, PassportService passport, LocalSwaps swaps, PlayExtras extras) {
        this.extras = extras;
        this.service = service;
        this.passport = passport;
        this.swaps = swaps;
    }

    /** past = 지난 문제를 푸는 중(date 가 그 날짜) */
    public record Body(String guest, String date, Integer shown, String choice, Boolean past) {}
    public record Say(String date, String body) {}
    public record Order(List<Integer> order) {}
    public record Extras(boolean past, PlayExtras.Week week, boolean scramble) {}

    private void limit(HttpServletRequest req) { limiter.check(uid() != null ? "u:" + uid() : "ip:" + req.getRemoteAddr()); }

    private static Long uid() { return CurrentUser.idOptional().orElse(null); }
    private static String lang(HttpServletRequest req) { return String.valueOf(req.getHeader("Accept-Language")).split("[,;]")[0].strip(); }
    private static <T> ResponseEntity<T> orEmpty(T x) { return x == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(x); }

    /** 내보낼 문제가 없으면 204. past=날짜 면 지난 문제 */
    @GetMapping("/puzzles/today")
    public ResponseEntity<PuzzleService.State> today(@RequestParam(required = false) String guest, @RequestParam(required = false) String past, HttpServletRequest req) {
        return orEmpty(service.state(uid(), guest, past, lang(req)));
    }

    @PostMapping("/puzzles/today/hint")
    public PuzzleService.State hint(@RequestBody Body b, HttpServletRequest req) { limit(req); return service.hint(uid(), b.guest(), b.date(), b.shown(), Boolean.TRUE.equals(b.past()), lang(req)); }

    @PostMapping("/puzzles/today/guess")
    public PuzzleService.State guess(@RequestBody Body b, HttpServletRequest req) { limit(req); return service.guess(uid(), b.guest(), b.date(), b.choice(), Boolean.TRUE.equals(b.past()), lang(req)); }

    @GetMapping("/puzzles/past")
    public PuzzleService.PastList past(@RequestParam(required = false) String guest, HttpServletRequest req) { return service.past(uid(), guest, lang(req)); }

    /** 콘솔에서 켠 것만: 지난 문제 · 이번 주 모임 · 뒤죽박죽 조리법 */
    @GetMapping("/puzzles/extras")
    public Extras extras(HttpServletRequest req) { return new Extras(service.on("PAST"), extras.week(uid(), lang(req)), extras.scramble() != null); }

    @GetMapping("/puzzles/talk")
    public PlayExtras.Talk talk(@RequestParam String date, @RequestParam(required = false) String guest) { return extras.talk(uid(), guest, date); }

    @PostMapping("/puzzles/talk")
    public PlayExtras.Talk say(@RequestBody Say b, HttpServletRequest req) { CurrentUser.id(); talkLimiter.check("u:" + uid()); return extras.say(CurrentUser.id(), b.date(), b.body()); }

    @GetMapping("/puzzles/scramble")
    public ResponseEntity<PlayExtras.Scramble> scramble() { return orEmpty(extras.scramble()); }

    @PostMapping("/puzzles/scramble/{id}")
    public PlayExtras.Checked check(@PathVariable long id, @RequestBody Order b, HttpServletRequest req) { limit(req); return extras.check(id, b.order()); }

    /** 모두에게 보이는 완성 사진(새것부터) */
    @GetMapping("/community/photos")
    public List<PlayExtras.Photo> photos(@RequestParam(defaultValue = "12") int size) { return extras.photos(uid(), null, null, size); }

    @PostMapping("/puzzles/today/open")
    public ResponseEntity<Void> open(@RequestBody Body b) {
        service.opened(uid(), b.guest(), b.date());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me/passport")
    public PassportService.Passport passport() { return passport.of(CurrentUser.id()); }

    @GetMapping("/recipes/{id}/swaps")
    public List<LocalSwaps.Swap> swaps(@PathVariable long id) { return swaps.forRecipe(id); }
}
