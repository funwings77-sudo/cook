package com.sotdam.api.cook;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.UserRepository;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 내가 만든 요리 기록(완성 사진·별점·메모). 사진은 본인만 보는 서명 URL. 별점 점수 반영은 /recipes/{id}/events RATE가 맡는다. */
@RestController
@RequestMapping("/api/v1/me/cooks")
public class CookController {
    public interface Logs extends JpaRepository<CookLog, Long> {
        List<CookLog> findTop100ByUserIdOrderByCookedAtDesc(Long userId);
    }

    private final Logs logs;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final StorageService storage;
    private final UserRepository users;

    public CookController(Logs logs, RecipeRepository recipes, RecipeMapper mapper, StorageService storage, UserRepository users) {
        this.logs = logs;
        this.recipes = recipes;
        this.mapper = mapper;
        this.storage = storage;
        this.users = users;
    }

    public record View(long id, RecipeDtos.RecipeCard recipe, String cookedAt, Integer rating, String note, String photoUrl,
                       @JsonProperty("public") boolean publicReview, String comment, String videoUrl) {}

    /** v3: public=true면 공개 조리 인증(후기) — 사진·영상·한 줄 후기가 레시피 상세의 '요리 후기'에 나온다 */
    public record Body(Long recipeId, Integer rating, String note, String photoUploadId, String videoUploadId,
                       @JsonProperty("public") Boolean publicReview, String comment) {}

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
        if (b.comment() != null && b.comment().strip().length() > 300) throw ApiException.invalid("한 줄 후기는 300자까지예요");
        l.setPublicComment(b.comment() == null || b.comment().isBlank() ? null : b.comment().strip());
        if (Boolean.TRUE.equals(b.publicReview())) {
            if (!"PUBLISHED".equals(r.getStatus())) throw ApiException.invalid("공개된 레시피에만 요리 후기를 공개할 수 있어요");
            l.setPublicReview(true);
        }
        logs.save(l);
        return view(l);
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
