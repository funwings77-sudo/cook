package com.sotdam.api.community;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.kitchen.PersonalLimits;
import com.sotdam.api.kitchen.RecipeFacts;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Engagement;
import com.sotdam.api.recipe.EngagementRepository;
import com.sotdam.api.recipe.EngagementService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 커뮤니티 Q&A(요리·제빵·발효·자유) + 전문가 상담.
 *  - 전문가 상담(expertRequested)은 구독 회원만(FREE → 402 PLAN_REQUIRED), 월 5개(PLUS·FAMILY)·20개(MASTER)
 *  - 질문이 올라오면 그 분류에 검수 레시피가 있는 크리에이터에게 EXPERT_QUESTION 알림
 *  - 전문가(EXPERT 배지) 답변이 채택되면, 질문자의 '요리 완료 1회'만큼 참여 점수를 그 크리에이터에게 기록한다(구독 풀 배분 근거).
 *    → PoolDistributor는 바꾸지 않는다: 이 점수는 engagements에 eventType=EXPERT_ANSWER로 쌓이고, 질문자가 유료 구독자일 때만 풀에 반영된다.
 */
@Service
public class CommunityService {
    public static final List<String> BOARDS = List.of("COOKING", "BAKING", "FERMENT", "GENERAL");
    public static final String EXPERT_EVENT = "EXPERT_ANSWER";

    public record RecipeRef(long id, String slug, String title) {}
    public record ThreadView(long id, String board, String title, String body, PublicUsers.PublicUser author, String createdAt, int answerCount,
                             Long acceptedAnswerId, boolean expertRequested, RecipeRef recipe, List<String> photoUrls, String status) {}
    public record AnswerView(long id, PublicUsers.PublicUser author, String body, String createdAt, boolean accepted, int helpful, boolean helpfulByMe) {}
    public record ThreadDetail(ThreadView thread, List<AnswerView> answers, boolean canAccept) {}

    private final CommunityRepos.Threads threads;
    private final CommunityRepos.Answers answers;
    private final CommunityRepos.Helpfuls helpfuls;
    private final CommunityRepos.CommunityRecipes communityRecipes;
    private final RecipeRepository recipes;
    private final UserRepository users;
    private final PublicUsers publicUsers;
    private final StorageService storage;
    private final NotificationService notifications;
    private final EntitlementService entitlements;
    private final EngagementRepository engagements;
    private final PolicyService policy;

    public CommunityService(CommunityRepos.Threads threads, CommunityRepos.Answers answers, CommunityRepos.Helpfuls helpfuls,
                            CommunityRepos.CommunityRecipes communityRecipes, RecipeRepository recipes, UserRepository users, PublicUsers publicUsers,
                            StorageService storage, NotificationService notifications, EntitlementService entitlements, EngagementRepository engagements,
                            PolicyService policy) {
        this.threads = threads;
        this.answers = answers;
        this.helpfuls = helpfuls;
        this.communityRecipes = communityRecipes;
        this.recipes = recipes;
        this.users = users;
        this.publicUsers = publicUsers;
        this.storage = storage;
        this.notifications = notifications;
        this.entitlements = entitlements;
        this.engagements = engagements;
        this.policy = policy;
    }

    public ThreadView view(CommunityRepos.Thread t) {
        Recipe r = t.getRecipeId() == null ? null : recipes.findById(t.getRecipeId()).filter(x -> "PUBLISHED".equals(x.getStatus())).orElse(null);
        List<String> photos = t.getPhotoIds().stream().map(id -> storage.urlForId(id).orElse(null)).filter(Objects::nonNull).toList();
        return new ThreadView(t.getId(), t.getBoard(), t.getTitle(), t.getBody(), publicUsers.of(t.getAuthorId(), PublicUsers.categoryOf(t.getBoard())),
                t.getCreatedAt().toString(), t.getAnswerCount(), t.getAcceptedAnswerId(), t.isExpertRequested(),
                r == null ? null : new RecipeRef(r.getId(), r.getSlug(), r.getTitle()), photos, t.getStatus());
    }

    @Transactional(readOnly = true)
    public RecipeService.PageResult<ThreadView> list(String board, String q, boolean expert, boolean mine, Long viewerId, int page) {
        if (board != null && !BOARDS.contains(board)) throw ApiException.invalid("게시판은 COOKING·BAKING·FERMENT·GENERAL 중 하나예요");
        if (mine && viewerId == null) throw ApiException.unauthorized();
        String like = q == null || q.isBlank() ? null : "%" + q.strip().toLowerCase().replace("%", "").replace("_", "") + "%";
        int size = 20;
        Page<CommunityRepos.Thread> p = threads.search(board, expert, mine ? viewerId : null, like, PageRequest.of(Math.max(page, 0), size));
        return new RecipeService.PageResult<>(p.getContent().stream().map(this::view).toList(), Math.max(page, 0), size, p.getTotalElements());
    }

    private CommunityRepos.Thread visibleThread(long id) {
        return threads.findById(id).filter(t -> !t.isHidden()).orElseThrow(() -> ApiException.notFound("질문"));
    }

    @Transactional(readOnly = true)
    public ThreadDetail detail(long id, Long viewerId) {
        CommunityRepos.Thread t = visibleThread(id);
        String category = PublicUsers.categoryOf(t.getBoard());
        List<AnswerView> list = answers.findByThreadIdOrderByCreatedAtAsc(id).stream().filter(a -> !a.isHidden())
                .sorted(Comparator.comparing(CommunityRepos.Answer::isAccepted).reversed()
                        .thenComparing(CommunityRepos.Answer::getHelpful, Comparator.reverseOrder())
                        .thenComparing(CommunityRepos.Answer::getCreatedAt))
                .map(a -> new AnswerView(a.getId(), publicUsers.of(a.getAuthorId(), category), a.getBody(), a.getCreatedAt().toString(), a.isAccepted(),
                        a.getHelpful(), viewerId != null && helpfuls.existsByAnswerIdAndUserId(a.getId(), viewerId))).toList();
        boolean canAccept = viewerId != null && viewerId.equals(t.getAuthorId()) && t.getAcceptedAnswerId() == null && !"CLOSED".equals(t.getStatus());
        return new ThreadDetail(view(t), list, canAccept);
    }

    @Transactional
    public ThreadView ask(long uid, String board, String title, String body, Long recipeId, List<String> photoUploadIds, boolean expertRequested) {
        if (board == null || !BOARDS.contains(board)) throw ApiException.invalid("게시판은 COOKING·BAKING·FERMENT·GENERAL 중 하나예요");
        String ti = title == null ? "" : title.strip(), bo = body == null ? "" : body.strip();
        if (ti.length() < 2 || ti.length() > 120) throw ApiException.invalid("제목은 2~120자예요");
        if (bo.isEmpty() || bo.length() > 5000) throw ApiException.invalid("내용은 1~5,000자예요");
        User u = users.findById(uid).orElseThrow(ApiException::unauthorized);
        if (recipeId != null && !RecipeFacts.visibleTo(recipes.findById(recipeId).filter(r -> "PUBLISHED".equals(r.getStatus())).orElse(null), u))
            throw ApiException.notFound("레시피");
        List<String> photos = photoUploadIds == null ? List.of() : photoUploadIds.stream().distinct().toList();
        if (photos.size() > 4) throw ApiException.invalid("사진은 4장까지예요");
        photos.forEach(p -> storage.requireOwned(p, uid, "COMMUNITY"));
        if (expertRequested) {
            String plan = entitlements.planOf(uid);
            int quota = PersonalLimits.expertMonthly(plan);
            if (quota <= 0) throw PersonalLimits.planRequired("전문가 상담은 구독 회원만 이용할 수 있어요");
            Instant monthStart = Months.startOf(YearMonth.now(Months.KST));
            if (threads.countByAuthorIdAndExpertRequestedTrueAndCreatedAtAfter(uid, monthStart) >= quota)
                throw ApiException.limit("이번 달 전문가 상담 " + quota + "개를 다 썼어요");
        }
        CommunityRepos.Thread t = new CommunityRepos.Thread();
        t.setBoard(board); t.setTitle(ti); t.setBody(bo); t.setAuthorId(uid); t.setRecipeId(recipeId);
        t.setPhotoIds(new ArrayList<>(photos)); t.setExpertRequested(expertRequested);
        threads.save(t);
        if (expertRequested) {
            String category = PublicUsers.categoryOf(board);
            communityRecipes.expertIds(category).stream().filter(id -> id != uid).limit(50).forEach(id ->
                    notifications.notify(id, "EXPERT_QUESTION", "전문가 상담 질문이 왔어요", null, "'{title}' · 48시간 안에 답변해 주세요", NotificationService.p("title", ti), "/studio/expert-questions"));
        }
        return view(t);
    }

    @Transactional
    public AnswerView answer(long uid, long threadId, String body) {
        CommunityRepos.Thread t = visibleThread(threadId);
        if ("CLOSED".equals(t.getStatus())) throw ApiException.conflict("닫힌 질문이에요");
        String bo = body == null ? "" : body.strip();
        if (bo.isEmpty() || bo.length() > 5000) throw ApiException.invalid("답변은 1~5,000자예요");
        users.findById(uid).orElseThrow(ApiException::unauthorized);
        CommunityRepos.Answer a = new CommunityRepos.Answer();
        a.setThreadId(threadId); a.setAuthorId(uid); a.setBody(bo);
        answers.save(a);
        t.setAnswerCount(t.getAnswerCount() + 1);
        t.setUpdatedAt(Instant.now());
        if (t.getAuthorId() != uid)
            notifications.notify(t.getAuthorId(), "NEW_ANSWER", "질문에 답변이 달렸어요", null, "'{title}'", NotificationService.p("title", t.getTitle()), "/community/threads/" + t.getId());
        return new AnswerView(a.getId(), publicUsers.of(uid, PublicUsers.categoryOf(t.getBoard())), a.getBody(), a.getCreatedAt().toString(), false, 0, false);
    }

    /** 오늘의 한 솥 한 줄 대화: 답변과 같은 자리에 쌓되, 글을 연 운영 계정에 줄마다 알림을 보내지 않는다 */
    @Transactional
    public void say(long uid, long threadId, String body) {
        CommunityRepos.Thread t = visibleThread(threadId);
        if ("CLOSED".equals(t.getStatus())) throw ApiException.conflict("닫힌 글이에요");
        CommunityRepos.Answer a = new CommunityRepos.Answer();
        a.setThreadId(threadId); a.setAuthorId(uid); a.setBody(body);
        answers.save(a);
        t.setAnswerCount(t.getAnswerCount() + 1);
        t.setUpdatedAt(Instant.now());
    }

    @Transactional
    public void accept(long uid, long answerId) {
        CommunityRepos.Answer a = answers.findById(answerId).filter(x -> !x.isHidden()).orElseThrow(() -> ApiException.notFound("답변"));
        CommunityRepos.Thread t = visibleThread(a.getThreadId());
        if (t.getAuthorId() != uid) throw ApiException.forbidden("질문한 사람만 채택할 수 있어요");
        if (a.getAuthorId() == uid) throw ApiException.conflict("내 답변은 채택할 수 없어요");
        if (t.getAcceptedAnswerId() != null) throw ApiException.conflict("이미 채택한 답변이 있어요");
        a.setAccepted(true);
        t.setAcceptedAnswerId(a.getId());
        t.setStatus("ANSWERED");
        t.setUpdatedAt(Instant.now());
        notifications.notify(a.getAuthorId(), "ANSWER_ACCEPTED", "답변이 채택됐어요", null, "'{title}'", NotificationService.p("title", t.getTitle()), "/community/threads/" + t.getId());
        String category = PublicUsers.categoryOf(t.getBoard());
        if (publicUsers.isExpert(a.getAuthorId(), category)) creditExpert(uid, a.getAuthorId(), t, category);
    }

    /**
     * 전문가 답변 채택 → 질문자(uid)가 그 크리에이터의 가장 관련 있는 공개 레시피를 '요리 완료' 한 번 한 것과 같은 점수를 기록.
     * 레시피 고르기: 질문에 붙은 레시피(그 크리에이터 것) → 같은 분류의 검수 레시피 → 아무 공개 레시피(검수·별점 순).
     * 부정 방지: 사용자 하루 점수 상한(EngagementService.DAILY_POINT_CAP)을 그대로 지킨다.
     */
    void creditExpert(long askerId, long expertId, CommunityRepos.Thread t, String category) {
        List<Recipe> own = communityRecipes.findByCreatorIdAndStatusOrderByPublishedAtDesc(expertId, "PUBLISHED");
        if (own.isEmpty()) return;
        Recipe target = own.stream().filter(r -> r.getId().equals(t.getRecipeId())).findFirst()
                .or(() -> own.stream().filter(r -> category == null || category.equals(r.getCategory()))
                        .sorted(Comparator.comparing(Recipe::isVerified).reversed().thenComparing(Recipe::getRatingSum, Comparator.reverseOrder()))
                        .findFirst())
                .orElse(own.getFirst());
        int points = policy.current().pointsFor("COOK_COMPLETE");
        Instant now = Instant.now();
        long today = engagements.pointsSince(askerId, Months.startOfDay(Months.today()));
        if (today + points > EngagementService.DAILY_POINT_CAP) points = (int) Math.max(0, EngagementService.DAILY_POINT_CAP - today);
        Engagement e = new Engagement();
        e.setUserId(askerId); e.setRecipeId(target.getId()); e.setCreatorId(expertId);
        e.setEventType(EXPERT_EVENT); e.setPoints(points); e.setYm(Months.ym(now)); e.setOccurredAt(now);
        engagements.save(e);
    }

    @Transactional
    public void helpful(long uid, long answerId) {
        CommunityRepos.Answer a = answers.findById(answerId).filter(x -> !x.isHidden()).orElseThrow(() -> ApiException.notFound("답변"));
        visibleThread(a.getThreadId());
        if (a.getAuthorId() == uid) throw ApiException.conflict("내 답변에는 누를 수 없어요");
        if (helpfuls.existsByAnswerIdAndUserId(answerId, uid)) return;
        CommunityRepos.Helpful h = new CommunityRepos.Helpful();
        h.setAnswerId(answerId); h.setUserId(uid);
        helpfuls.save(h);
        a.setHelpful(a.getHelpful() + 1);
    }

    /** 스튜디오: 내 전문 분류의 답변 대기 전문가 상담 */
    @Transactional(readOnly = true)
    public List<ThreadView> expertQuestions(long creatorId) {
        List<String> cats = communityRecipes.expertCategories(creatorId);
        if (cats.isEmpty()) return List.of();
        return threads.findTop100ByExpertRequestedTrueAndStatusAndHiddenFalseOrderByCreatedAtAsc("OPEN").stream()
                .filter(t -> t.getAuthorId() != creatorId)
                .filter(t -> { String c = PublicUsers.categoryOf(t.getBoard()); return c == null || cats.contains(c); })
                .map(this::view).toList();
    }
}
