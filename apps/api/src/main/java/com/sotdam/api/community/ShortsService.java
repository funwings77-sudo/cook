package com.sotdam.api.community;

import com.sotdam.api.ads.AdService;
import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.cook.CookLog;
import com.sotdam.api.kitchen.RecipeFacts;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 숏폼 피드: 공개 레시피 단계의 반복 영상(STEP) + 공개 조리 인증 영상(COOK)을 STEP 2개 · COOK 1개씩 섞는다.
 * 잠긴 레시피(구독·단품)는 미리보기 단계(앞 2단계)만. FREE·비로그인은 콘텐츠 8개마다 광고 1개(Placement SHORTS), 구독자는 광고 없음.
 * cursor는 콘텐츠 순번(광고 제외). 지금 규모에서는 매 요청 후보를 모아 자르고, 커지면 미리 계산한 피드 테이블로 옮긴다.
 */
@Service
public class ShortsService {
    public static final int PAGE = 10;
    public static final int AD_EVERY = 8;

    public record Author(long id, String displayName, String avatarUrl) {}
    public record ShortItem(String id, String kind, String videoUrl, String posterUrl, String caption, RecipeDtos.RecipeCard recipe, Author author,
                        long likes, boolean likedByMe) {}
    public record ShortsPage(List<Object> items, String nextCursor) {}

    private record Item(String id, String kind, Recipe recipe, CookLog cook, RecipeDtos.Step step) {}

    private final RecipeRepository recipes;
    private final CommunityRepos.PublicCooks cooks;
    private final CommunityRepos.ShortLikes shortLikes;
    private final CommunityRepos.CookLikes cookLikes;
    private final CookReviewService cookReviews;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final StorageService storage;
    private final EntitlementService entitlements;
    private final AdService ads;

    public ShortsService(RecipeRepository recipes, CommunityRepos.PublicCooks cooks, CommunityRepos.ShortLikes shortLikes, CommunityRepos.CookLikes cookLikes,
                         CookReviewService cookReviews, RecipeMapper mapper, UserRepository users, StorageService storage, EntitlementService entitlements,
                         AdService ads) {
        this.recipes = recipes;
        this.cooks = cooks;
        this.shortLikes = shortLikes;
        this.cookLikes = cookLikes;
        this.cookReviews = cookReviews;
        this.mapper = mapper;
        this.users = users;
        this.storage = storage;
        this.entitlements = entitlements;
        this.ads = ads;
    }

    private List<Item> candidates(User viewer) {
        Long vid = viewer == null ? null : viewer.getId();
        List<Item> steps = new ArrayList<>();
        Map<Long, Recipe> published = new HashMap<>();
        // 단계 영상이 있는 공개 레시피만 읽는다(전체 레시피를 통째로 읽지 않게)
        List<Recipe> list = new ArrayList<>(recipes.findAllById(recipes.findPublishedIdsWithLoopVideo()));
        list.sort((a, b) -> {
            int c = (b.getPublishedAt() == null ? a.getPublishedAt() == null ? 0 : -1 : a.getPublishedAt() == null ? 1 : b.getPublishedAt().compareTo(a.getPublishedAt()));
            return c != 0 ? c : Long.compare(b.getId(), a.getId());
        });
        for (Recipe r : list) {
            if (!RecipeFacts.visibleTo(r, viewer)) continue;
            published.put(r.getId(), r);
            boolean full = entitlements.canReadFully(vid, r);
            for (RecipeDtos.Step s : r.getSteps()) {
                if (s.loopVideoUrl() == null || s.loopVideoUrl().isBlank()) continue;
                if (!full && s.order() > 2) continue;
                steps.add(new Item("STEP:" + r.getId() + ":" + s.order(), "STEP", r, null, s));
            }
        }
        List<Item> cookItems = new ArrayList<>();
        List<CookLog> cookLogs = cooks.findTop500ByPublicReviewTrueAndHiddenFalseAndVideoFileIdIsNotNullOrderByCookedAtDesc();
        java.util.Set<Long> need = new java.util.HashSet<>();
        for (CookLog c : cookLogs) if (!published.containsKey(c.getRecipeId())) need.add(c.getRecipeId());
        for (Recipe r : recipes.findAllById(need)) {
            if ("PUBLISHED".equals(r.getStatus()) && RecipeFacts.visibleTo(r, viewer)) published.put(r.getId(), r);
        }
        for (CookLog c : cookLogs) {
            Recipe r = published.get(c.getRecipeId());
            if (r != null) cookItems.add(new Item("COOK:" + c.getId(), "COOK", r, c, null));
        }
        List<Item> out = new ArrayList<>(steps.size() + cookItems.size());
        int si = 0, ci = 0;
        while (si < steps.size() || ci < cookItems.size()) {
            for (int k = 0; k < 2 && si < steps.size(); k++) out.add(steps.get(si++));
            if (ci < cookItems.size()) out.add(cookItems.get(ci++));
        }
        return out;
    }

    @Transactional
    public ShortsPage feed(String cursor, Long viewerId, String deviceId) {
        int offset;
        try { offset = cursor == null || cursor.isBlank() ? 0 : Integer.parseInt(cursor); } catch (NumberFormatException e) { throw ApiException.invalid("cursor가 올바르지 않아요"); }
        if (offset < 0) throw ApiException.invalid("cursor가 올바르지 않아요");
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        List<Item> all = candidates(viewer);
        List<String> pantry = viewer == null ? List.of() : viewer.getPantry();
        boolean showAds = entitlements.showsAds(viewerId);
        List<Object> items = new ArrayList<>();
        int end = Math.min(all.size(), offset + PAGE);
        for (int g = offset; g < end; g++) {
            Item it = all.get(g);
            items.add(view(it, viewerId, pantry));
            if (showAds && (g + 1) % AD_EVERY == 0) ads.serve("SHORTS", it.recipe().getId(), viewerId, deviceId).ifPresent(items::add);
        }
        return new ShortsPage(items, end < all.size() ? String.valueOf(end) : null);
    }

    private ShortItem view(Item it, Long viewerId, List<String> pantry) {
        Recipe r = it.recipe();
        RecipeDtos.RecipeCard card = mapper.card(r, pantry);
        if ("STEP".equals(it.kind())) {
            User creator = users.findById(r.getCreatorId()).orElse(null);
            return new ShortItem(it.id(), "STEP", it.step().loopVideoUrl(), r.getCoverUrl(), it.step().text(), card,
                    new Author(r.getCreatorId(), creator == null ? "알 수 없음" : creator.getDisplayName(), null),
                    shortLikes.countByShortId(it.id()), viewerId != null && shortLikes.existsByShortIdAndUserId(it.id(), viewerId));
        }
        CookLog c = it.cook();
        User u = users.findById(c.getUserId()).orElse(null);
        String poster = c.getPhotoFileId() == null ? r.getCoverUrl() : storage.urlForId(c.getPhotoFileId()).orElse(r.getCoverUrl());
        return new ShortItem(it.id(), "COOK", storage.urlForId(c.getVideoFileId()).orElse(null), poster,
                c.getPublicComment() == null ? r.getTitle() + " 만들어 봤어요" : c.getPublicComment(), card,
                new Author(c.getUserId(), u == null ? "알 수 없음" : u.getDisplayName(), null),
                c.getLikeCount(), viewerId != null && cookLikes.existsByCookIdAndUserId(c.getId(), viewerId));
    }

    /** STEP:{recipeId}:{order} 또는 COOK:{cookId} */
    @Transactional
    public void like(String shortId, long uid, boolean on) {
        String[] p = shortId == null ? new String[0] : shortId.split(":");
        try {
            if (p.length == 2 && "COOK".equals(p[0])) {
                long cookId = Long.parseLong(p[1]);
                if (on) cookReviews.like(cookId, uid); else cookReviews.unlike(cookId, uid);
                return;
            }
            if (p.length == 3 && "STEP".equals(p[0])) {
                long rid = Long.parseLong(p[1]);
                int order = Integer.parseInt(p[2]);
                Recipe r = recipes.findById(rid).filter(x -> "PUBLISHED".equals(x.getStatus())).orElseThrow(() -> ApiException.notFound("숏폼"));
                if (r.getSteps().stream().noneMatch(s -> s.order() == order && s.loopVideoUrl() != null)) throw ApiException.notFound("숏폼");
                String id = "STEP:" + rid + ":" + order;
                if (on) {
                    if (!shortLikes.existsByShortIdAndUserId(id, uid)) {
                        CommunityRepos.ShortLike l = new CommunityRepos.ShortLike();
                        l.setShortId(id); l.setUserId(uid);
                        shortLikes.save(l);
                    }
                } else shortLikes.findByShortIdAndUserId(id, uid).ifPresent(shortLikes::delete);
                return;
            }
        } catch (NumberFormatException e) {
            throw ApiException.notFound("숏폼");
        }
        throw ApiException.notFound("숏폼");
    }
}
