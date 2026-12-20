package com.sotdam.api.user;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.recipe.UsageLog;
import com.sotdam.api.security.CurrentUser;
import java.time.LocalDate;
import java.time.Period;
import java.util.List;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/me")
public class MeController {
    public static final int ADULT_AGE = 19; // 청소년 보호법: 만 19세 미만 청소년
    private final UserRepository users;
    private final UserViews views;
    private final EntitlementService entitlements;
    private final UsageLog.Repo usage;
    private final RecipeService recipes;
    private final com.sotdam.api.pantry.PantryEntryService pantryEntries;
    private final AccountDeletionService deletion;

    public MeController(UserRepository users, UserViews views, EntitlementService entitlements, UsageLog.Repo usage, RecipeService recipes,
                        com.sotdam.api.pantry.PantryEntryService pantryEntries, AccountDeletionService deletion) {
        this.pantryEntries = pantryEntries;
        this.deletion = deletion;
        this.users = users;
        this.views = views;
        this.entitlements = entitlements;
        this.usage = usage;
        this.recipes = recipes;
    }

    private User me() { return users.findById(CurrentUser.id()).orElseThrow(ApiException::unauthorized); }

    /** 탈퇴할 때 비밀번호가 필요한지(소셜로만 가입한 계정은 '탈퇴'라고 적어 확인) */
    public record DeletionInfo(boolean needsPassword, String confirmText) {}

    @GetMapping("/deletion")
    public DeletionInfo deletionInfo() { return new DeletionInfo(deletion.needsPassword(CurrentUser.id()), AccountDeletionService.CONFIRM_TEXT); }

    public record DeleteBody(String password, String confirm) {}

    /** 회원 탈퇴 — 되돌릴 수 없다. 개인정보를 지우고 남은 로그인 토큰을 막는다 */
    @PostMapping("/deletion")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void delete(@RequestBody DeleteBody b) { deletion.delete(CurrentUser.id(), b.password(), b.confirm()); }

    @GetMapping
    @Transactional(readOnly = true)
    public UserViews.UserView get() { return views.of(me()); }

    public record AdultBody(String birthDate, String name) {}

    /**
     * 개발용 성인 확인. 운영에서는 휴대폰 본인확인(PASS 등) 결과의 생년월일·CI를 서버 대 서버로 받아 검증해야 하며,
     * 사용자가 입력한 생년월일을 그대로 믿으면 안 된다.
     */
    @PostMapping("/adult-verification")
    @Transactional
    public UserViews.UserView adult(@RequestBody AdultBody b) {
        LocalDate birth;
        try { birth = LocalDate.parse(b.birthDate()); } catch (Exception e) { throw ApiException.invalid("생년월일은 YYYY-MM-DD 형식이에요"); }
        User u = me();
        u.setBirthDate(birth);
        int age = Period.between(birth, Months.today()).getYears();
        if (age < ADULT_AGE) throw ApiException.forbidden("만 " + ADULT_AGE + "세 이상만 이용할 수 있어요");
        u.setAdultVerified(true);
        return views.of(u);
    }

    public record PrefBody(List<String> avoidIngredients, String unit) {}

    @PutMapping("/preferences")
    @Transactional
    public UserViews.UserView preferences(@RequestBody PrefBody b) {
        User u = me();
        if (b.avoidIngredients() != null) u.setAvoidIngredients(b.avoidIngredients().stream().map(String::trim).filter(s -> !s.isEmpty()).distinct().limit(50).toList());
        if (b.unit() != null) {
            if (!List.of("HOUSEHOLD", "METRIC").contains(b.unit())) throw ApiException.invalid("단위는 HOUSEHOLD 또는 METRIC이에요");
            u.setUnit(b.unit());
        }
        return views.of(u);
    }

    @GetMapping("/pantry")
    @Transactional(readOnly = true)
    public List<String> pantry() { return me().getPantry(); }

    public record PantryBody(List<String> items) {}

    @PutMapping("/pantry")
    @Transactional
    public List<String> setPantry(@RequestBody PantryBody b) {
        User u = me();
        u.setPantry(b.items() == null ? List.of() : b.items().stream().map(String::trim).filter(s -> !s.isEmpty()).distinct().limit(100).toList());
        pantryEntries.syncNames(u.getId(), u.getPantry()); // v5: 두는 곳·양·기한 정보도 같은 이름 목록에 맞춘다
        return u.getPantry();
    }

    public record SuggestResult(int remaining, List<RecipeDtos.RecipeCard> recipes) {}

    /**
     * "이걸로 만들 수 있는 것 보여 줘" — 현재는 가진 재료 일치율 순위. 3단계에서 Python AI 서비스(임베딩·대체 재료)로 교체.
     * FREE는 월 3회.
     */
    @PostMapping("/pantry/suggest")
    @Transactional
    public SuggestResult suggest() {
        User u = me();
        int limit = entitlements.limits(u.getId()).aiPantryPerMonth();
        String ym = Months.currentYm();
        long used = usage.countByUserIdAndUsageKeyAndYm(u.getId(), "AI_PANTRY", ym);
        if (used >= limit) throw ApiException.limit("이번 달 무료 추천 " + limit + "회를 다 썼어요. 플러스로 무제한 이용해 보세요");
        if (u.getPantry().isEmpty()) throw ApiException.invalid("먼저 가진 재료를 담아 주세요");
        UsageLog log = new UsageLog();
        log.setUserId(u.getId()); log.setUsageKey("AI_PANTRY"); log.setYm(ym);
        usage.save(log);
        var page = recipes.search(new RecipeService.Query(null, null, null, null, null, u.getPantry(), null, 0, 6), u.getId());
        int remaining = limit == Integer.MAX_VALUE ? -1 : (int) (limit - used - 1);
        return new SuggestResult(remaining, page.items());
    }
}
