package com.sotdam.api.community;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.cook.CookLog;
import com.sotdam.api.kitchen.RecipeFacts;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 공개 조리 인증(후기): 레시피별 목록 · 좋아요 · 크리에이터 답글 · 스튜디오 모아보기 */
@Service
public class CookReviewService {
    public record Reply(String text, String at) {}
    public record PublicCook(long id, PublicUsers.PublicUser user, Integer rating, String comment, String photoUrl, String videoUrl, String createdAt,
                             int likes, boolean likedByMe, Reply creatorReply, boolean mine) {}
    /** 이용후기 목록 + 레시피 별점 요약(한 사람이 하나씩) + 내가 쓴 후기(어느 쪽에 있든) */
    public record ReviewPage(List<PublicCook> items, int page, int size, long total, double rating, int ratingCount, PublicCook mine) {}
    public record RecipeRef(long id, String title) {}
    public record StudioCook(long id, PublicUsers.PublicUser user, Integer rating, String comment, String photoUrl, String videoUrl, String createdAt,
                             int likes, boolean likedByMe, Reply creatorReply, RecipeRef recipe) {}

    private final CommunityRepos.PublicCooks cooks;
    private final CommunityRepos.CookLikes likes;
    private final RecipeRepository recipes;
    private final UserRepository users;
    private final PublicUsers publicUsers;
    private final StorageService storage;
    private final NotificationService notifications;

    public CookReviewService(CommunityRepos.PublicCooks cooks, CommunityRepos.CookLikes likes, RecipeRepository recipes, UserRepository users,
                             PublicUsers publicUsers, StorageService storage, NotificationService notifications) {
        this.cooks = cooks;
        this.likes = likes;
        this.recipes = recipes;
        this.users = users;
        this.publicUsers = publicUsers;
        this.storage = storage;
        this.notifications = notifications;
    }

    public PublicCook view(CookLog c, String category, Long viewerId) {
        boolean liked = viewerId != null && likes.existsByCookIdAndUserId(c.getId(), viewerId);
        return new PublicCook(c.getId(), publicUsers.of(c.getUserId(), category), c.getRating(), c.getPublicComment(),
                c.getPhotoFileId() == null ? null : storage.urlForId(c.getPhotoFileId()).orElse(null),
                c.getVideoFileId() == null ? null : storage.urlForId(c.getVideoFileId()).orElse(null),
                c.getCookedAt().toString(), c.getLikeCount(), liked,
                c.getReplyText() == null ? null : new Reply(c.getReplyText(), c.getReplyAt().toString()),
                viewerId != null && viewerId.equals(c.getUserId()));
    }

    @Transactional(readOnly = true)
    public ReviewPage forRecipe(long recipeId, int page, Long viewerId) {
        Recipe r = recipes.findById(recipeId).orElseThrow(() -> ApiException.notFound("레시피"));
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        if (!"PUBLISHED".equals(r.getStatus()) || !RecipeFacts.visibleTo(r, viewer)) {
            if (r.isAdultOnly() && "PUBLISHED".equals(r.getStatus())) throw ApiException.adultRequired();
            throw ApiException.notFound("레시피");
        }
        int size = 20;
        Page<CookLog> p = cooks.findByRecipeIdAndPublicReviewTrueAndHiddenFalseOrderByCookedAtDesc(recipeId, PageRequest.of(Math.max(page, 0), size));
        PublicCook mine = viewerId == null ? null
                : cooks.findFirstByRecipeIdAndUserIdAndPublicReviewTrueAndHiddenFalseOrderByCookedAtDesc(recipeId, viewerId).map(c -> view(c, r.getCategory(), viewerId)).orElse(null);
        return new ReviewPage(p.getContent().stream().map(c -> view(c, r.getCategory(), viewerId)).toList(), Math.max(page, 0), size, p.getTotalElements(),
                r.rating(), r.getRatingCount(), mine);
    }

    private CookLog publicCook(long cookId) {
        return cooks.findById(cookId).filter(c -> c.isPublicReview() && !c.isHidden()).orElseThrow(() -> ApiException.notFound("요리 후기"));
    }

    @Transactional
    public void like(long cookId, long uid) {
        CookLog c = publicCook(cookId);
        if (likes.existsByCookIdAndUserId(cookId, uid)) return;
        CommunityRepos.CookLike l = new CommunityRepos.CookLike();
        l.setCookId(cookId); l.setUserId(uid);
        likes.save(l);
        c.setLikeCount(c.getLikeCount() + 1);
        if (c.getUserId() != uid) {
            String who = users.findById(uid).map(User::getDisplayName).orElse("누군가");
            String title = recipes.findById(c.getRecipeId()).map(Recipe::getTitle).orElse("레시피");
            notifications.notify(c.getUserId(), "COOK_LIKED", "요리 후기에 좋아요", null, "{who}님이 '{title}' 후기를 좋아해요", NotificationService.p("who", who, "title", title), "/recipes/" + c.getRecipeId() + "#cooks");
        }
    }

    @Transactional
    public void unlike(long cookId, long uid) {
        CookLog c = cooks.findById(cookId).orElseThrow(() -> ApiException.notFound("요리 후기"));
        likes.findByCookIdAndUserId(cookId, uid).ifPresent(l -> {
            likes.delete(l);
            c.setLikeCount(Math.max(0, c.getLikeCount() - 1));
        });
    }

    @Transactional
    public PublicCook reply(long cookId, long uid, String text) {
        CookLog c = publicCook(cookId);
        Recipe r = recipes.findById(c.getRecipeId()).orElseThrow(() -> ApiException.notFound("레시피"));
        if (r.getCreatorId() != uid) throw ApiException.forbidden("레시피를 만든 크리에이터만 답글을 달 수 있어요");
        String t = text == null ? "" : text.strip();
        if (t.isEmpty() || t.length() > 1000) throw ApiException.invalid("답글은 1~1,000자예요");
        c.setReplyText(t);
        c.setReplyAt(Instant.now());
        if (c.getUserId() != uid)
            notifications.notify(c.getUserId(), "COOK_REPLY", "크리에이터가 답글을 달았어요", null, "'{title}' · {reply}",
                    NotificationService.p("title", r.getTitle(), "reply", t.length() > 60 ? t.substring(0, 60) + "…" : t), "/recipes/" + r.getSlug() + "#cooks");
        return view(c, r.getCategory(), uid);
    }

    @Transactional(readOnly = true)
    public RecipeService.PageResult<StudioCook> forCreator(long creatorId, int page) {
        int size = 20;
        Page<CookLog> p = cooks.forCreator(creatorId, PageRequest.of(Math.max(page, 0), size));
        List<StudioCook> items = p.getContent().stream().map(c -> {
            Recipe r = recipes.findById(c.getRecipeId()).orElse(null);
            PublicCook v = view(c, r == null ? null : r.getCategory(), creatorId);
            return new StudioCook(v.id(), v.user(), v.rating(), v.comment(), v.photoUrl(), v.videoUrl(), v.createdAt(), v.likes(), v.likedByMe(),
                    v.creatorReply(), new RecipeRef(c.getRecipeId(), r == null ? "" : r.getTitle()));
        }).toList();
        return new RecipeService.PageResult<>(items, Math.max(page, 0), size, p.getTotalElements());
    }
}
