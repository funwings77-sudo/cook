package com.sotdam.api.seed;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.community.CommunityRepos;
import com.sotdam.api.cook.CookController;
import com.sotdam.api.cook.CookLog;
import com.sotdam.api.kitchen.Collections;
import com.sotdam.api.kitchen.MealEntry;
import com.sotdam.api.kitchen.MealPlanService;
import com.sotdam.api.kitchen.ShoppingService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * v3 B2 개발용 시드(문장은 새로 쓴 예시): 공개 요리 후기, Q&A(채택된 전문가 답변 포함), 팔로우, user@sotdam.dev의 장보기·이번 주 식단·레시피 박스,
 * 숏폼용 단계 반복 영상 주소(개발용 자리표시 URL)와 SHORTS 광고 캠페인. 이미 있으면 건너뛴다(멱등).
 */
@Component
@Order(30)
@ConditionalOnProperty(name = "sotdam.seed.enabled", havingValue = "true")
public class CommunitySeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(CommunitySeeder.class);
    /** 개발용 자리표시 주소 — 운영에서는 크리에이터가 단계 영상을 올린다 */
    static final String LOOP_BASE = "https://media.sotdam.dev/loops/";

    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final RecipeRepository recipes;
    private final CookController.Logs cookLogs;
    private final CommunityRepos.Threads threads;
    private final CommunityRepos.Answers answers;
    private final CommunityRepos.Follows follows;
    private final CommunityRepos.Helpfuls helpfuls;
    private final ShoppingService shopping;
    private final MealEntry.Repo meals;
    private final Collections.Boxes boxes;
    private final Collections.Entries entries;
    private final AdRepos.Campaigns campaigns;
    private final CommerceRepos.Products products;

    public CommunitySeeder(UserRepository users, CreatorProfileRepository profiles, RecipeRepository recipes, CookController.Logs cookLogs,
                           CommunityRepos.Threads threads, CommunityRepos.Answers answers, CommunityRepos.Follows follows, CommunityRepos.Helpfuls helpfuls,
                           ShoppingService shopping, MealEntry.Repo meals, Collections.Boxes boxes, Collections.Entries entries,
                           AdRepos.Campaigns campaigns, CommerceRepos.Products products) {
        this.users = users;
        this.profiles = profiles;
        this.recipes = recipes;
        this.cookLogs = cookLogs;
        this.threads = threads;
        this.answers = answers;
        this.follows = follows;
        this.helpfuls = helpfuls;
        this.shopping = shopping;
        this.meals = meals;
        this.boxes = boxes;
        this.entries = entries;
        this.campaigns = campaigns;
        this.products = products;
    }

    private Optional<User> user(String email) { return users.findByEmailIgnoreCase(email); }
    private Optional<Recipe> recipe(String slug) { return recipes.findBySlug(slug); }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (threads.count() > 0) return;
        User member = user("user@sotdam.dev").orElse(null), free = user("free@sotdam.dev").orElse(null);
        User creator = user("creator@sotdam.dev").orElse(null), baker = user("baker@sotdam.dev").orElse(null), biz = user("business@sotdam.dev").orElse(null);
        Recipe kimchi = recipe("kimchi-fried-rice").orElse(null), doenjang = recipe("doenjang-stew").orElse(null), saltbread = recipe("salt-butter-roll").orElse(null);
        Recipe makgeolli = recipe("home-makgeolli").orElse(null), baek = recipe("white-kimchi").orElse(null), oyako = recipe("chicken-egg-rice-bowl").orElse(null);
        if (member == null || free == null || creator == null || baker == null || biz == null || kimchi == null || doenjang == null || saltbread == null) {
            log.info("v3 커뮤니티 시드 건너뜀: 기본 시드 계정·레시피가 없어요");
            return;
        }

        // 숏폼: 단계 반복 영상(자리표시)
        for (Recipe r : List.of(kimchi, doenjang, saltbread)) loops(r);

        // 공개 요리 후기 + 크리에이터 답글
        CookLog c1 = cook(free, kimchi, 5, "찬밥 남은 거로 15분 만에 됐어요. 파 기름이 핵심!", Duration.ofDays(2));
        c1.setReplyText("파 기름을 살려 주셨네요. 다음엔 김치 국물 한 숟가락도 넣어 보세요!");
        c1.setReplyAt(Instant.now().minus(Duration.ofDays(1)));
        // user@sotdam.dev의 개인 요리 기록은 비워 둔다(요리 기록 화면은 본인이 직접 남긴 것만)
        cook(baker, kimchi, 4, "달걀 반숙으로 올리니 더 맛있어요", Duration.ofDays(1));
        cook(baker, doenjang, 5, "물로만 끓였는데도 구수해요", Duration.ofHours(20));
        cook(free, saltbread, 4, "바닥이 바삭하게 잘 나왔어요", Duration.ofHours(6));

        // Q&A — 발효: 구독 회원의 전문가 상담 + 채택된 전문가(검수 발효 레시피 보유) 답변
        CommunityRepos.Thread t1 = thread(member, "FERMENT", "막걸리에서 시큼한 냄새가 나요, 괜찮을까요?",
                "담근 지 4일째인데 시큼한 냄새가 나고 기포가 계속 올라와요. 표면에 곰팡이는 없어요. 그대로 두어도 될까요?", makgeolli, true, Duration.ofDays(3));
        CommunityRepos.Answer a1 = answer(t1, biz, "시큼한 향과 기포는 발효가 활발하다는 신호예요. 실내가 25℃보다 따뜻하면 산미가 빨리 올라오니 서늘한 곳(18~22℃)으로 옮기고, "
                + "6~7일째에 맛을 보고 거르세요. 털 있는 곰팡이나 색이 보이면 그때는 버려야 해요.", Duration.ofDays(2));
        a1.setAccepted(true);
        t1.setAcceptedAnswerId(a1.getId());
        t1.setStatus("ANSWERED");
        // 제빵: 답변 2개(하나는 도움돼요 1)
        CommunityRepos.Thread t2 = thread(free, "BAKING", "소금빵 바닥이 자꾸 타요", "200℃에 15분 굽는데 바닥만 까맣게 돼요. 오븐 문제일까요?", saltbread, false, Duration.ofDays(1));
        CommunityRepos.Answer a2 = answer(t2, baker, "버터가 녹아 바닥에서 튀겨지듯 구워져서 그래요. 팬을 한 칸 위로 올리거나 팬 아래에 빈 팬을 한 장 더 받쳐 보세요.", Duration.ofHours(20));
        answer(t2, member, "저는 190℃로 낮추고 2분 더 구우니 괜찮았어요!", Duration.ofHours(10));
        CommunityRepos.Helpful h = new CommunityRepos.Helpful();
        h.setAnswerId(a2.getId()); h.setUserId(member.getId());
        helpfuls.save(h);
        a2.setHelpful(1);
        thread(member, "GENERAL", "집에서 칼 가는 방법 추천해 주세요", "숫돌이 처음인데 몇 방 숫돌부터 사면 될까요?", null, false, Duration.ofHours(5));

        // 팔로우
        follow(member, creator);
        follow(member, baker);
        follow(free, creator);

        // user@sotdam.dev: 장보기 · 이번 주 식단 · 레시피 박스
        shopping.addRecipe(member, kimchi, 2, false);
        LocalDate monday = MealPlanService.monday(Months.today().toString());
        meal(member, monday, "DINNER", kimchi);
        meal(member, monday, "DINNER", doenjang);
        if (baek != null) meal(member, monday, "DINNER", baek);
        if (oyako != null) meal(member, monday.plusDays(1), "LUNCH", oyako);
        Collections.Box box = new Collections.Box();
        box.setUserId(member.getId()); box.setName("주말 집밥"); box.setEmoji("🍚");
        boxes.save(box);
        for (Recipe r : List.of(kimchi, doenjang)) {
            Collections.Entry e = new Collections.Entry();
            e.setCollectionId(box.getId()); e.setRecipeId(r.getId());
            entries.save(e);
        }

        // 숏폼 광고(FREE만 8개당 1개)
        if (campaigns.findByStatusAndPlacement("ACTIVE", "SHORTS").isEmpty()) {
            Campaign c = new Campaign();
            c.setAdvertiserId(biz.getId()); c.setName("숏폼 · 전통 누룩"); c.setPlacement("SHORTS"); c.setBillingModel("CPM");
            c.setDailyBudget(50_000); c.setTotalBudget(500_000); c.setStartDate(Months.today().minusDays(1)); c.setEndDate(Months.today().plusDays(30));
            c.setTitle("집에서 빚는 막걸리, 누룩부터 제대로");
            c.setLandingRecipeId(makgeolli == null ? null : makgeolli.getId());
            products.findByActiveTrueOrderByIdDesc().stream().filter(p -> p.getTitle().contains("누룩")).findFirst().ifPresent(p -> c.setLandingProductId(p.getId()));
            c.setStatus("ACTIVE");
            campaigns.save(c);
        }
        log.info("v3 커뮤니티 시드 완료: 요리 후기 4, 질문 3, 팔로우 3, 장보기·식단·박스(user@sotdam.dev)");
    }

    private void loops(Recipe r) {
        List<RecipeDtos.Step> out = new ArrayList<>();
        boolean changed = false;
        for (RecipeDtos.Step s : r.getSteps()) {
            if (s.loopVideoUrl() == null) {
                @SuppressWarnings("unchecked")
                Map<String, Object> m = Json.MAPPER.convertValue(s, LinkedHashMap.class);
                m.put("loopVideoUrl", LOOP_BASE + r.getSlug() + "/" + s.order() + ".mp4");
                out.add(Json.MAPPER.convertValue(m, RecipeDtos.Step.class));
                changed = true;
            } else out.add(s);
        }
        if (changed) r.setSteps(out);
    }

    private CookLog cook(User u, Recipe r, int rating, String comment, Duration ago) {
        CookLog l = new CookLog();
        l.setUserId(u.getId()); l.setRecipeId(r.getId()); l.setRating(rating); l.setPublicReview(true); l.setPublicComment(comment);
        l.setCookedAt(Instant.now().minus(ago));
        return cookLogs.save(l);
    }

    private CommunityRepos.Thread thread(User u, String board, String title, String body, Recipe r, boolean expert, Duration ago) {
        CommunityRepos.Thread t = new CommunityRepos.Thread();
        t.setBoard(board); t.setTitle(title); t.setBody(body); t.setAuthorId(u.getId()); t.setRecipeId(r == null ? null : r.getId());
        t.setExpertRequested(expert); t.setCreatedAt(Instant.now().minus(ago)); t.setUpdatedAt(t.getCreatedAt());
        return threads.save(t);
    }

    private CommunityRepos.Answer answer(CommunityRepos.Thread t, User u, String body, Duration ago) {
        CommunityRepos.Answer a = new CommunityRepos.Answer();
        a.setThreadId(t.getId()); a.setAuthorId(u.getId()); a.setBody(body); a.setCreatedAt(Instant.now().minus(ago));
        answers.save(a);
        t.setAnswerCount(t.getAnswerCount() + 1);
        return a;
    }

    private void follow(User follower, User creator) {
        CommunityRepos.Follow f = new CommunityRepos.Follow();
        f.setFollowerId(follower.getId()); f.setCreatorId(creator.getId());
        follows.save(f);
        profiles.findById(creator.getId()).ifPresent(p -> p.setFollowers(p.getFollowers() + 1));
    }

    private void meal(User u, LocalDate d, String slot, Recipe r) {
        MealEntry e = new MealEntry();
        e.setUserId(u.getId()); e.setMealDate(d); e.setSlot(slot); e.setServings(2); e.setRecipeId(r.getId());
        meals.save(e);
    }
}
