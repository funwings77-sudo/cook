package com.sotdam.api.community;

import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 커뮤니티: 공개 조리 인증 · Q&A · 신고 · 팔로우·크리에이터 페이지 · 숏폼 */
@RestController
@RequestMapping("/api/v1")
public class CommunityController {
    private final CookReviewService cooks;
    private final CommunityService community;
    private final ReportService reports;
    private final FollowService follows;
    private final ShortsService shorts;

    public CommunityController(CookReviewService cooks, CommunityService community, ReportService reports, FollowService follows, ShortsService shorts) {
        this.cooks = cooks;
        this.community = community;
        this.reports = reports;
        this.follows = follows;
        this.shorts = shorts;
    }

    private static Long viewer() { return CurrentUser.idOptional().orElse(null); }

    // ───────── 공개 조리 인증 ─────────
    @GetMapping("/recipes/{id}/cooks")
    public RecipeService.PageResult<CookReviewService.PublicCook> recipeCooks(@PathVariable long id, @RequestParam(defaultValue = "0") int page) {
        return cooks.forRecipe(id, page, viewer());
    }

    @PostMapping("/cooks/{id}/like")
    public ResponseEntity<Void> likeCook(@PathVariable long id) {
        cooks.like(id, CurrentUser.id());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/cooks/{id}/like")
    public ResponseEntity<Void> unlikeCook(@PathVariable long id) {
        cooks.unlike(id, CurrentUser.id());
        return ResponseEntity.noContent().build();
    }

    public record ReplyBody(String text) {}

    @PostMapping("/cooks/{id}/reply")
    public CookReviewService.PublicCook reply(@PathVariable long id, @RequestBody ReplyBody b) { return cooks.reply(id, CurrentUser.id(), b.text()); }

    // ───────── Q&A ─────────
    @GetMapping("/community/threads")
    public RecipeService.PageResult<CommunityService.ThreadView> threads(@RequestParam(required = false) String board, @RequestParam(required = false) String q,
                                                                          @RequestParam(defaultValue = "false") boolean expert,
                                                                          @RequestParam(defaultValue = "false") boolean mine,
                                                                          @RequestParam(defaultValue = "0") int page) {
        return community.list(board, q, expert, mine, viewer(), page);
    }

    @GetMapping("/community/threads/{id}")
    public CommunityService.ThreadDetail thread(@PathVariable long id) { return community.detail(id, viewer()); }

    public record AskBody(String board, String title, String body, Long recipeId, List<String> photoUploadIds, Boolean expertRequested) {}

    @PostMapping("/community/threads")
    public CommunityService.ThreadView ask(@RequestBody AskBody b) {
        return community.ask(CurrentUser.id(), b.board(), b.title(), b.body(), b.recipeId(), b.photoUploadIds(), Boolean.TRUE.equals(b.expertRequested()));
    }

    public record AnswerBody(String body) {}

    @PostMapping("/community/threads/{id}/answers")
    public CommunityService.AnswerView answer(@PathVariable long id, @RequestBody AnswerBody b) { return community.answer(CurrentUser.id(), id, b.body()); }

    @PostMapping("/community/answers/{id}/accept")
    public ResponseEntity<Void> accept(@PathVariable long id) {
        community.accept(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/community/answers/{id}/helpful")
    public ResponseEntity<Void> helpful(@PathVariable long id) {
        community.helpful(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    // ───────── 신고 ─────────
    public record ReportBody(String targetType, Long targetId, String reason) {}

    @PostMapping("/reports")
    public ResponseEntity<Void> report(@RequestBody ReportBody b) {
        reports.create(CurrentUser.id(), b.targetType(), b.targetId(), b.reason());
        return ResponseEntity.noContent().build();
    }

    // ───────── 팔로우 ─────────
    @PostMapping("/creators/{id}/follow")
    public ResponseEntity<Void> follow(@PathVariable long id) {
        follows.follow(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/creators/{id}/follow")
    public ResponseEntity<Void> unfollow(@PathVariable long id) {
        follows.unfollow(CurrentUser.id(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/creators/{handle}")
    public FollowService.CreatorPage creator(@PathVariable String handle) { return follows.page(handle, viewer()); }

    @GetMapping("/me/feed")
    public RecipeService.PageResult<RecipeDtos.RecipeCard> feed(@RequestParam(defaultValue = "0") int page) { return follows.feed(CurrentUser.id(), page, 20); }

    @GetMapping("/me/following")
    public List<RecipeDtos.CreatorSummary> following() { return follows.following(CurrentUser.id()); }

    // ───────── 숏폼 ─────────
    @GetMapping("/shorts")
    public ShortsService.ShortsPage shorts(@RequestParam(required = false) String cursor,
                                           @RequestHeader(value = "X-Device-Id", required = false) String deviceId) {
        return shorts.feed(cursor, viewer(), deviceId);
    }

    @PostMapping("/shorts/{id}/like")
    public ResponseEntity<Void> likeShort(@PathVariable String id) {
        shorts.like(id, CurrentUser.id(), true);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/shorts/{id}/like")
    public ResponseEntity<Void> unlikeShort(@PathVariable String id) {
        shorts.like(id, CurrentUser.id(), false);
        return ResponseEntity.noContent().build();
    }
}
