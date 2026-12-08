package com.sotdam.api.master;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.billing.BillingService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.LedgerEntry;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.RevenuePolicy;
import com.sotdam.api.revenue.SettlementService;
import com.sotdam.api.revenue.Statement;
import com.sotdam.api.revenue.StatementRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.studio.StudioController;
import com.sotdam.api.studio.StudioService;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.Role;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import com.sotdam.api.user.UserViews;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/master")
public class MasterController {
    private final MasterService service;
    private final UserRepository users;
    private final UserViews views;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final AdRepos.Campaigns campaigns;
    private final PolicyService policy;
    private final SettlementService settlement;
    private final StatementRepository statements;
    private final LedgerService ledger;
    private final CreatorProfileRepository profiles;
    private final BillingService billing;

    public MasterController(MasterService service, UserRepository users, UserViews views, RecipeRepository recipes, RecipeMapper mapper,
                            AdRepos.Campaigns campaigns, PolicyService policy, SettlementService settlement, StatementRepository statements,
                            LedgerService ledger, CreatorProfileRepository profiles, BillingService billing) {
        this.service = service;
        this.users = users;
        this.views = views;
        this.recipes = recipes;
        this.mapper = mapper;
        this.campaigns = campaigns;
        this.policy = policy;
        this.settlement = settlement;
        this.statements = statements;
        this.ledger = ledger;
        this.profiles = profiles;
        this.billing = billing;
    }

    @GetMapping("/dashboard")
    public Map<String, Object> dashboard(@RequestParam(required = false) String month) {
        return service.dashboard(StudioService.currentOr(month));
    }

    // ───────── 회원 ─────────
    public record PageView<T>(List<T> items, int page, int size, long total) {}

    @GetMapping("/users")
    @Transactional(readOnly = true)
    public PageView<UserViews.UserView> users(@RequestParam(required = false) String q, @RequestParam(required = false) String role,
                                              @RequestParam(defaultValue = "0") int page) {
        var pg = users.search(q == null || q.isBlank() ? null : q, role, PageRequest.of(Math.max(page, 0), 20));
        return new PageView<>(pg.map(views::admin).getContent(), page, 20, pg.getTotalElements());
    }

    public record UserPatch(List<String> roles, Boolean suspended) {}

    @PatchMapping("/users/{id}")
    @Transactional
    public UserViews.UserView updateUser(@PathVariable long id, @RequestBody UserPatch b) {
        User u = users.findById(id).orElseThrow(() -> ApiException.notFound("회원"));
        if (b.roles() != null) {
            List<String> valid = Arrays.stream(Role.values()).map(Enum::name).toList();
            if (!valid.containsAll(b.roles()) || b.roles().isEmpty()) throw ApiException.invalid("역할을 확인해 주세요");
            boolean grantsMaster = b.roles().contains("SUPER_MASTER") && !u.has(Role.SUPER_MASTER);
            if ((grantsMaster || u.has(Role.SUPER_MASTER)) && !CurrentUser.hasRole("SUPER_MASTER"))
                throw ApiException.forbidden("슈퍼 마스터 권한은 슈퍼 마스터만 바꿀 수 있어요");
            if (u.getId() == CurrentUser.id() && !b.roles().contains("SUPER_MASTER") && u.has(Role.SUPER_MASTER))
                throw ApiException.conflict("내 슈퍼 마스터 권한은 스스로 뺄 수 없어요");
            u.setRoleList(b.roles());
            if ((b.roles().contains("CREATOR") || b.roles().contains("BUSINESS")) && profiles.findById(id).isEmpty()) {
                CreatorProfile p = new CreatorProfile();
                p.setUserId(id); p.setHandle("c" + id); p.setKind(b.roles().contains("BUSINESS") ? "BUSINESS" : "INDIVIDUAL");
                profiles.save(p);
            }
        }
        if (b.suspended() != null) {
            if (u.getId() == CurrentUser.id()) throw ApiException.conflict("내 계정은 정지할 수 없어요");
            u.setSuspended(b.suspended());
        }
        return views.admin(u);
    }

    // ───────── 검수 ─────────
    @GetMapping("/moderation")
    @Transactional(readOnly = true)
    public List<RecipeDtos.RecipeDetail> moderation() {
        return recipes.findByStatusOrderByUpdatedAtAsc("REVIEW").stream().map(r -> mapper.detail(r, null, false)).toList();
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.notify.NotificationService notifications;

    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.community.FollowService follows;

    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.sponsor.SponsorService sponsors;

    public record ApproveBody(Boolean verified) {}

    @PostMapping("/moderation/{id}/approve")
    @Transactional
    public ResponseEntity<Void> approve(@PathVariable long id, @RequestBody(required = false) ApproveBody b) {
        Recipe r = reviewing(id);
        com.sotdam.api.recipe.SafetyChecker.enforce(r);
        r.setStatus("PUBLISHED");
        r.setVerified(b != null && Boolean.TRUE.equals(b.verified()));
        r.setRejectReason(null);
        if (r.getPublishedAt() == null) r.setPublishedAt(Instant.now());
        notifications.notify(r.getCreatorId(), "RECIPE_APPROVED", "레시피가 공개됐어요", null,
                r.isVerified() ? "'{title}' · 전문가 검수 표시가 붙었어요" : "'{title}'", com.sotdam.api.notify.NotificationService.p("title", r.getTitle()), "/recipes/" + r.getSlug());
        follows.notifyNewRecipe(r); // v3 B2: 팔로워에게 NEW_RECIPE
        sponsors.onRecipeApproved(r); // v4 S1: 협찬 레시피면 COMPLETED → 크리에이터 85% 정산
        return ResponseEntity.noContent().build();
    }

    public record RejectBody(String reason) {}

    @PostMapping("/moderation/{id}/reject")
    @Transactional
    public ResponseEntity<Void> reject(@PathVariable long id, @RequestBody RejectBody b) {
        if (b.reason() == null || b.reason().isBlank()) throw ApiException.invalid("반려 사유를 적어 주세요");
        Recipe r = reviewing(id);
        r.setStatus("REJECTED");
        r.setRejectReason(b.reason().trim());
        notifications.notify(r.getCreatorId(), "RECIPE_REJECTED", "레시피를 고쳐 주세요", null, "'{title}' · {reason}", com.sotdam.api.notify.NotificationService.p("title", r.getTitle(), "reason", r.getRejectReason()), "/studio/recipes/" + r.getId());
        return ResponseEntity.noContent().build();
    }

    private Recipe reviewing(long id) {
        Recipe r = recipes.findById(id).orElseThrow(() -> ApiException.notFound("레시피"));
        if (!"REVIEW".equals(r.getStatus())) throw ApiException.conflict("검수 대기 중인 레시피가 아니에요");
        return r;
    }

    // ───────── 광고 심사 ─────────
    @GetMapping("/campaigns")
    @Transactional(readOnly = true)
    public List<StudioController.CampaignView> campaigns() {
        return campaigns.findAllByOrderByIdDesc().stream()
                .map(c -> StudioController.CampaignView.of(c, users.findById(c.getAdvertiserId()).map(User::getDisplayName).orElse("?"))).toList();
    }

    @PostMapping("/campaigns/{id}/{action}")
    @Transactional
    public ResponseEntity<Void> review(@PathVariable long id, @PathVariable String action) {
        Campaign c = campaigns.findById(id).orElseThrow(() -> ApiException.notFound("캠페인"));
        if (!"PENDING".equals(c.getStatus())) throw ApiException.conflict("심사 대기 캠페인이 아니에요");
        switch (action) {
            case "approve" -> c.setStatus("ACTIVE");
            case "reject" -> c.setStatus("REJECTED");
            default -> throw ApiException.notFound("동작");
        }
        boolean ok = "ACTIVE".equals(c.getStatus());
        notifications.notify(c.getAdvertiserId(), ok ? "CAMPAIGN_APPROVED" : "CAMPAIGN_REJECTED", ok ? "광고가 시작됐어요" : "광고가 승인되지 않았어요", null,
                ok ? "'{name}' · 오늘부터 노출돼요" : "'{name}' · 광고 정책을 확인해 주세요", com.sotdam.api.notify.NotificationService.p("name", c.getName()), "/studio/campaigns");
        return ResponseEntity.noContent().build();
    }

    // ───────── 수익 정책 ─────────
    @GetMapping("/policy")
    public RevenuePolicy getPolicy() { return policy.current(); }

    @PutMapping("/policy")
    public RevenuePolicy savePolicy(@RequestBody RevenuePolicy p) { return policy.save(p, CurrentUser.id()); }

    // ───────── 정산 ─────────
    public record CloseBody(String month) {}

    @PostMapping("/settlements/close")
    public SettlementService.CloseResult close(@RequestBody CloseBody b) { return settlement.close(b.month(), CurrentUser.id()); }

    public record MasterStatement(long id, String month, long gross, long carriedOver, long adjustments, long total, long withholdingTax, long vat,
                                  long payable, String status, String payoutDate, List<SettlementService.Line> lines, String payee, String payeeKind) {}

    @GetMapping("/settlements")
    @Transactional(readOnly = true)
    public List<MasterStatement> statements(@RequestParam(required = false) String month) {
        List<Statement> list = month == null || month.isBlank() ? statements.findAllByOrderByYmDescPayableDesc() : statements.findByYmOrderByPayableDesc(month);
        return list.stream().map(s -> {
            String name = users.findById(s.getPayeeId()).map(User::getDisplayName).orElse("#" + s.getPayeeId());
            String kind = profiles.findById(s.getPayeeId()).map(CreatorProfile::getKind).orElse("INDIVIDUAL");
            return new MasterStatement(s.getId(), s.getYm(), s.getGross(), s.getCarriedOver(), s.getAdjustments(), s.getTotal(), s.getWithholdingTax(),
                    s.getVat(), s.getPayable(), s.getStatus(), s.getPayoutDate() == null ? null : s.getPayoutDate().toString(), SettlementService.linesOf(s), name, kind);
        }).toList();
    }

    @PostMapping("/settlements/{id}/pay")
    public ResponseEntity<Void> pay(@PathVariable long id) {
        settlement.markPaid(id);
        return ResponseEntity.noContent().build();
    }

    // ───────── 원장 ─────────
    @GetMapping("/ledger")
    @Transactional(readOnly = true)
    public PageView<LedgerEntry> ledger(@RequestParam(required = false) String month, @RequestParam(defaultValue = "0") int page) {
        var pg = ledger.list(month == null || month.isBlank() ? null : month, PageRequest.of(Math.max(page, 0), 50));
        return new PageView<>(pg.getContent(), page, 50, pg.getTotalElements());
    }

    @GetMapping("/ledger/check")
    public Map<String, Long> ledgerCheck() { return Map.of("imbalance", ledger.imbalance()); }

    // ───────── B2B 데이터 라이선스 계약 입금 ─────────
    public record DataLicenseBody(String buyer, long supplyKrw) {}

    @PostMapping("/data-licenses")
    public Map<String, Long> dataLicense(@RequestBody DataLicenseBody b) {
        if (b.supplyKrw() <= 0 || b.buyer() == null || b.buyer().isBlank()) throw ApiException.invalid("구매처와 금액을 확인해 주세요");
        var p = billing.businessPayment(CurrentUser.id(), "DATA_API", b.supplyKrw(), "data-" + b.buyer() + "-" + System.currentTimeMillis(), "데이터 라이선스 · " + b.buyer());
        return Map.of("purchaseId", p.getId());
    }
}
