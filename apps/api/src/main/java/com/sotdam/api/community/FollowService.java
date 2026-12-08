package com.sotdam.api.community;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.course.ClassController;
import com.sotdam.api.course.ClassCourse;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.kitchen.RecipeFacts;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 크리에이터 팔로우 · 크리에이터 페이지 · 팔로우 피드 · 새 레시피 알림 */
@Service
public class FollowService {
    public record CreatorPage(RecipeDtos.CreatorSummary creator, String bio, long followers, boolean following, long recipeCount,
                              List<RecipeDtos.RecipeCard> recipes, List<ClassController.ClassView> classes, long guidesAnswered) {}

    private final CommunityRepos.Follows follows;
    private final CommunityRepos.CommunityRecipes recipes;
    private final CommunityRepos.Answers answers;
    private final CreatorProfileRepository profiles;
    private final UserRepository users;
    private final RecipeMapper mapper;
    private final ClassCourseRepository classes;
    private final ClassController classViews;
    private final NotificationService notifications;

    public FollowService(CommunityRepos.Follows follows, CommunityRepos.CommunityRecipes recipes, CommunityRepos.Answers answers,
                         CreatorProfileRepository profiles, UserRepository users, RecipeMapper mapper, ClassCourseRepository classes,
                         ClassController classViews, NotificationService notifications) {
        this.follows = follows;
        this.recipes = recipes;
        this.answers = answers;
        this.profiles = profiles;
        this.users = users;
        this.mapper = mapper;
        this.classes = classes;
        this.classViews = classViews;
        this.notifications = notifications;
    }

    @Transactional
    public void follow(long uid, long creatorId) {
        if (uid == creatorId) throw ApiException.conflict("나를 팔로우할 수는 없어요");
        CreatorProfile p = profiles.findById(creatorId).orElseThrow(() -> ApiException.notFound("크리에이터"));
        if (follows.existsByFollowerIdAndCreatorId(uid, creatorId)) return;
        CommunityRepos.Follow f = new CommunityRepos.Follow();
        f.setFollowerId(uid); f.setCreatorId(creatorId);
        follows.save(f);
        p.setFollowers((int) follows.countByCreatorId(creatorId));
        String who = users.findById(uid).map(User::getDisplayName).orElse("누군가");
        notifications.notify(creatorId, "NEW_FOLLOWER", "새 팔로워가 생겼어요", null, "{who}님이 팔로우해요", NotificationService.p("who", who), "/studio");
    }

    @Transactional
    public void unfollow(long uid, long creatorId) {
        follows.findByFollowerIdAndCreatorId(uid, creatorId).ifPresent(f -> {
            follows.delete(f);
            follows.flush();
            profiles.findById(creatorId).ifPresent(p -> p.setFollowers((int) follows.countByCreatorId(creatorId)));
        });
    }

    @Transactional(readOnly = true)
    public CreatorPage page(String handle, Long viewerId) {
        CreatorProfile p = profiles.findByHandle(handle).orElseThrow(() -> ApiException.notFound("크리에이터"));
        User viewer = viewerId == null ? null : users.findById(viewerId).orElse(null);
        List<String> pantry = viewer == null ? List.of() : viewer.getPantry();
        List<Recipe> published = recipes.findByCreatorIdAndStatusOrderByPublishedAtDesc(p.getUserId(), "PUBLISHED");
        List<RecipeDtos.RecipeCard> cards = published.stream().filter(r -> RecipeFacts.visibleTo(r, viewer)).limit(30).map(r -> mapper.card(r, pantry)).toList();
        List<ClassController.ClassView> cls = classes.findByCreatorIdOrderByIdDesc(p.getUserId()).stream().filter(ClassCourse::isActive).map(classViews::view).toList();
        return new CreatorPage(mapper.creator(p.getUserId()), p.getBio() == null ? "" : p.getBio(), follows.countByCreatorId(p.getUserId()),
                viewerId != null && follows.existsByFollowerIdAndCreatorId(viewerId, p.getUserId()), published.size(), cards, cls,
                answers.countByAuthorIdAndHiddenFalse(p.getUserId()));
    }

    @Transactional(readOnly = true)
    public RecipeService.PageResult<RecipeDtos.RecipeCard> feed(long uid, int page, int size) {
        User u = users.findById(uid).orElseThrow(ApiException::unauthorized);
        int s = Math.min(Math.max(size, 1), 50);
        Page<Recipe> p = recipes.feed(uid, u.isAdultVerified(), PageRequest.of(Math.max(page, 0), s));
        return new RecipeService.PageResult<>(p.getContent().stream().map(r -> mapper.card(r, u.getPantry())).toList(), Math.max(page, 0), s, p.getTotalElements());
    }

    /** 홈 '팔로우한 크리에이터의 새 레시피'(최대 n개) */
    @Transactional(readOnly = true)
    public List<RecipeDtos.RecipeCard> latestFor(long uid, int n) { return feed(uid, 0, n).items(); }

    @Transactional(readOnly = true)
    public List<RecipeDtos.CreatorSummary> following(long uid) {
        return follows.findByFollowerIdOrderByCreatedAtDesc(uid).stream().map(f -> mapper.creator(f.getCreatorId())).toList();
    }

    /** 검수 승인 → 팔로워에게 NEW_RECIPE(대규모가 되면 배치 작업으로 옮긴다) */
    @Transactional
    public void notifyNewRecipe(Recipe r) {
        if (!"PUBLISHED".equals(r.getStatus())) return;
        String name = users.findById(r.getCreatorId()).map(User::getDisplayName).orElse("크리에이터");
        for (CommunityRepos.Follow f : follows.findTop1000ByCreatorId(r.getCreatorId()))
            notifications.notify(f.getFollowerId(), "NEW_RECIPE", "새 레시피가 올라왔어요", null, "{name}님의 '{title}'", NotificationService.p("name", name, "title", r.getTitle()), "/recipes/" + r.getSlug());
    }
}
