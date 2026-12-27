package com.sotdam.api.cook;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.community.CommunityRepos;
import com.sotdam.api.recipe.EngagementService;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.UserRepository;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 내가 만든 요리 기록(완성 사진·별점·메모). 사진은 본인만 보는 서명 URL. 별점 점수 반영은 /recipes/{id}/events RATE가 맡는다. */
@RestController
@RequestMapping("/api/v1/me/cooks")
public class CookController {
    public interface Logs extends JpaRepository<CookLog, Long> {
        List<CookLog> findTop100ByUserIdOrderByCookedAtDesc(Long userId);
        List<CookLog> findByUserIdAndRecipeIdOrderByCookedAtDesc(Long userId, Long recipeId);
    }

    private final Logs logs;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final StorageService storage;
    private final UserRepository users;
    private final EngagementService engagement;
    private final CommunityRepos.CookLikes likes;

    public CookController(Logs logs, RecipeRepository recipes, RecipeMapper mapper, StorageService storage, UserRepository users,
                          EngagementService engagement, CommunityRepos.CookLikes likes) {
        this.logs = logs;
        this.recipes = recipes;
        this.mapper = mapper;
        this.storage = storage;
        this.users = users;
        this.engagement = engagement;
        this.likes = likes;
    }

    public record View(long id, RecipeDtos.RecipeCard recipe, String cookedAt, Integer rating, String note, String photoUrl,
                       @JsonProperty("public") boolean publicReview, String comment, String videoUrl) {}

    /** v3: public=true면 공개 조리 인증(후기) — 사진·영상·한 줄 후기가 레시피 상세의 '요리 후기'에 나온다 */
    public record Body(Long recipeId, Integer rating, String note, String photoUploadId, String videoUploadId,
                       @JsonProperty("public") Boolean publicReview, String comment,
                       /** 고칠 때만: 붙어 있던 사진 · 영상 빼기 */ Boolean removeMedia) {}

    private static final int COMMENT_MAX = 500;

    @PostMapping
    @Transactional
    public View create(@RequestBody Body b) {
        long uid = CurrentUser.id();
        if (b.recipeId() == null) throw ApiException.invalid("recipeId가 필요해요");
        var r = recipes.findById(b.recipeId()).orElseThrow(() -> ApiException.notFound("레시피"));
        if (b.rating() != null && (b.rating() < 1 || b.rating() > 5)) throw ApiException.invalid("별점은 1~5예요");
        if (b.note() != null && b.note().length() > 500) throw ApiException.invalid("메모는 500자까지예요");
        CookLog l = new CookLog();
        l.setUserId(uid); l.setRecipeId(r.getId()); l.setRating(b.rating()); l.setNote(b.note());
        if (b.photoUploadId() != null) l.setPhotoFileId(storage.requireOwned(b.photoUploadId(), uid, "COOK_PHOTO").getId());
        if (b.videoUploadId() != null) l.setVideoFileId(storage.requireOwned(b.videoUploadId(), uid, "COOK_VIDEO").getId());
        l.setPublicComment(comment(b));
        if (Boolean.TRUE.equals(b.publicReview())) {
            if (!"PUBLISHED".equals(r.getStatus())) throw ApiException.invalid("공개된 레시피에만 요리 후기를 공개할 수 있어요");
            requireContent(l);
            l.setPublicReview(true);
        }
        logs.save(l);
        if (l.isPublicReview() && l.getRating() != null) engagement.record(uid, r.getId(), "RATE", null, l.getRating(), null); // 후기 별점도 레시피 평균에(한 사람 하나)
        return view(l);
    }

    /** 내 후기 고치기: 별점 · 글 · 공개 여부 · 사진이나 영상(새로 올리면 바뀌고, removeMedia 면 빠진다). 보내지 않은 비공개 메모는 그대로 */
    @PutMapping("/{id}")
    @Transactional
    public View update(@PathVariable long id, @RequestBody Body b) {
        long uid = CurrentUser.id();
        CookLog l = own(id, uid);
        if (b.rating() != null && (b.rating() < 1 || b.rating() > 5)) throw ApiException.invalid("별점은 1~5예요");
        String oldPhoto = l.getPhotoFileId(), oldVideo = l.getVideoFileId();
        l.setRating(b.rating());
        l.setPublicComment(comment(b));
        if (b.photoUploadId() != null || b.videoUploadId() != null || Boolean.TRUE.equals(b.removeMedia())) {
            l.setPhotoFileId(b.photoUploadId() == null ? null : storage.requireOwned(b.photoUploadId(), uid, "COOK_PHOTO").getId());
            l.setVideoFileId(b.videoUploadId() == null ? null : storage.requireOwned(b.videoUploadId(), uid, "COOK_VIDEO").getId());
        }
        if (b.publicReview() != null) {
            if (b.publicReview() && !l.isPublicReview() && recipes.findById(l.getRecipeId()).filter(r -> "PUBLISHED".equals(r.getStatus())).isEmpty())
                throw ApiException.invalid("공개된 레시피에만 요리 후기를 공개할 수 있어요");
            l.setPublicReview(b.publicReview());
        }
        if (l.isPublicReview()) requireContent(l);
        syncRating(uid, l.getRecipeId());
        if (oldPhoto != null && !oldPhoto.equals(l.getPhotoFileId())) storage.delete(oldPhoto);
        if (oldVideo != null && !oldVideo.equals(l.getVideoFileId())) storage.delete(oldVideo);
        return view(l);
    }

    /** 내 후기 지우기: 글 · 별점 · 사진 · 영상 · 받은 좋아요까지 */
    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> delete(@PathVariable long id) {
        long uid = CurrentUser.id();
        CookLog l = own(id, uid);
        likes.deleteByCookId(id);
        logs.delete(l);
        logs.flush();
        syncRating(uid, l.getRecipeId());
        if (l.getPhotoFileId() != null) storage.delete(l.getPhotoFileId());
        if (l.getVideoFileId() != null) storage.delete(l.getVideoFileId());
        return ResponseEntity.noContent().build();
    }

    /** 남의 것이면 있는지도 알리지 않는다 */
    private CookLog own(long id, long uid) {
        return logs.findById(id).filter(x -> x.getUserId() == uid).orElseThrow(() -> ApiException.notFound("요리 후기"));
    }

    private static String comment(Body b) {
        String c = b.comment() == null ? "" : b.comment().strip();
        if (c.length() > COMMENT_MAX) throw ApiException.invalid("후기는 500자까지예요");
        return c.isEmpty() ? null : c;
    }

    private static void requireContent(CookLog l) {
        if (l.getRating() == null && l.getPublicComment() == null && l.getPhotoFileId() == null && l.getVideoFileId() == null)
            throw ApiException.invalid("별점, 글, 사진 가운데 하나는 남겨 주세요");
    }

    /** 레시피 평균에 들어가는 내 별점 = 가장 최근 기록의 별점. 남은 별점이 없으면 평균에서 뺀다 */
    private void syncRating(long uid, long recipeId) {
        logs.findByUserIdAndRecipeIdOrderByCookedAtDesc(uid, recipeId).stream().map(CookLog::getRating).filter(java.util.Objects::nonNull).findFirst()
                .ifPresentOrElse(n -> engagement.record(uid, recipeId, "RATE", null, n, null), () -> engagement.clearRating(uid, recipeId));
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<View> list() { return logs.findTop100ByUserIdOrderByCookedAtDesc(CurrentUser.id()).stream().map(this::view).toList(); }

    private View view(CookLog l) {
        List<String> pantry = users.findById(l.getUserId()).map(u -> u.getPantry()).orElse(List.of());
        var card = recipes.findById(l.getRecipeId()).map(r -> mapper.card(r, pantry)).orElse(null);
        return new View(l.getId(), card, l.getCookedAt().toString(), l.getRating(), l.getNote(),
                l.getPhotoFileId() == null ? null : storage.urlForId(l.getPhotoFileId()).orElse(null),
                l.isPublicReview(), l.getPublicComment(), l.getVideoFileId() == null ? null : storage.urlForId(l.getVideoFileId()).orElse(null));
    }
}
