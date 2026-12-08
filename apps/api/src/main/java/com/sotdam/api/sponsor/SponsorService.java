package com.sotdam.api.sponsor;

import com.sotdam.api.b2b.B2b;
import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.market.V4;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.Stream;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A3 브랜드 협찬 매칭.
 *  사업자 공고 → 크리에이터 지원 → 사업자 수락(402 PAYMENT_REQUIRED → checkout SPONSORSHIP) → 결제되면 ACCEPTED
 *  → 크리에이터가 협찬 레시피 제출(DELIVERED, 레시피에 '광고 · {브랜드} 협찬' 표시가 붙고 지워지지 않음) → 검수 통과 COMPLETED → 크리에이터 85%(SPONSORSHIP)
 *  기한(deliverBy)까지 제출하지 않으면 스케줄러가 결제를 취소해 환불한다(REFUND).
 * 원장: 결제 때 공급가는 선수금(DEFERRED_REVENUE:SPONSORSHIP), 완료 때 85% → CREATOR_PAYABLE, 15% → REVENUE:SPONSORSHIP_FEE. PG 수수료는 플랫폼 부담.
 */
@Service
public class SponsorService {
    static final Set<String> CATEGORIES = Set.of("COOKING", "BAKING", "FERMENTATION");

    public record BriefView(long id, RecipeDtos.CreatorSummary brand, String title, String description, CommerceController.ProductView product,
                            String category, long feeKrw, int slots, int acceptedCount, String applyBy, String deliverBy, List<String> requirements,
                            String status, Boolean appliedByMe) {}

    public record ApplicationView(long id, BriefView brief, RecipeDtos.CreatorSummary creator, String pitch, List<Long> sampleRecipeIds, String status,
                                  RecipeDtos.RecipeCard deliveredRecipe, String createdAt) {}

    public record BriefInput(String title, String description, Long productId, String category, Long feeKrw, Integer slots, String applyBy,
                             String deliverBy, List<String> requirements) {}

    public record ApplyInput(String pitch, List<Long> sampleRecipeIds) {}

    public record Quote(String orderName, long amount) {}

    private final SponsorBrief.Repo briefs;
    private final SponsorBrief.AppRepo apps;
    private final CommerceRepos.Products products;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final B2b.Guard guard;
    private final NotificationService notifications;
    private final PurchaseRepository purchases;
    private final PolicyService policy;
    private final LedgerService ledger;
    private final EarningLineRepository earnings;

    public SponsorService(SponsorBrief.Repo briefs, SponsorBrief.AppRepo apps, CommerceRepos.Products products, RecipeRepository recipes, RecipeMapper mapper,
                          UserRepository users, B2b.Guard guard, NotificationService notifications, PurchaseRepository purchases, PolicyService policy,
                          LedgerService ledger, EarningLineRepository earnings) {
        this.briefs = briefs;
        this.apps = apps;
        this.products = products;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
        this.guard = guard;
        this.notifications = notifications;
        this.purchases = purchases;
        this.policy = policy;
        this.ledger = ledger;
        this.earnings = earnings;
    }

    // ───────── 보기 ─────────

    String statusOf(SponsorBrief b) {
        return "CLOSED".equals(b.getStatus()) || Months.today().isAfter(b.getApplyBy()) || b.getAcceptedCount() >= b.getSlots() ? "CLOSED" : "OPEN";
    }

    BriefView view(SponsorBrief b, Long viewer) {
        var pr = b.getProductId() == null ? null : products.findById(b.getProductId()).orElse(null);
        Boolean applied = viewer == null || viewer.equals(b.getBrandId()) ? null : apps.findByBriefIdAndCreatorId(b.getId(), viewer).isPresent();
        return new BriefView(b.getId(), mapper.creator(b.getBrandId()), b.getTitle(), b.getDescription(),
                pr == null ? null : CommerceController.ProductView.of(pr, mapper.creator(pr.getSellerId())), b.getCategory(), b.getFeeKrw(), b.getSlots(),
                b.getAcceptedCount(), b.getApplyBy().toString(), b.getDeliverBy().toString(), b.getRequirements(), statusOf(b), applied);
    }

    ApplicationView view(SponsorBrief.Application a, Long viewer) {
        SponsorBrief b = briefs.findById(a.getBriefId()).orElseThrow();
        RecipeDtos.RecipeCard delivered = a.getDeliveredRecipeId() == null ? null
                : recipes.findById(a.getDeliveredRecipeId()).map(r -> mapper.card(r, null)).orElse(null);
        return new ApplicationView(a.getId(), view(b, viewer), mapper.creator(a.getCreatorId()), a.getPitch(), a.samples(), a.getStatus(), delivered,
                a.getCreatedAt().toString());
    }

    // ───────── 사업자 ─────────

    @Transactional(readOnly = true)
    public List<BriefView> studioBriefs(long uid) {
        guard.requireBusiness(uid);
        return briefs.findByBrandIdOrderByIdDesc(uid).stream().map(b -> view(b, uid)).toList();
    }

    @Transactional
    public BriefView create(long uid, BriefInput in) {
        guard.requireBusiness(uid);
        if (in == null) throw ApiException.invalid("내용을 채워 주세요");
        SponsorBrief b = new SponsorBrief();
        b.setBrandId(uid);
        b.setTitle(V4.text(in.title(), "공고 제목", 120));
        b.setDescription(V4.text(in.description(), "설명", 2000));
        if (in.productId() != null)
            b.setProductId(products.findById(in.productId()).filter(p -> p.getSellerId() == uid).orElseThrow(() -> ApiException.notFound("내 상품")).getId());
        if (in.category() != null && !CATEGORIES.contains(in.category())) throw ApiException.invalid("분류는 COOKING·BAKING·FERMENTATION 중 하나예요");
        b.setCategory(in.category());
        long fee = in.feeKrw() == null ? 0 : in.feeKrw();
        if (fee < 10_000 || fee > 50_000_000) throw ApiException.invalid("협찬비는 1명당 10,000원~50,000,000원이에요");
        b.setFeeKrw(fee);
        if (in.slots() == null || in.slots() < 1 || in.slots() > 50) throw ApiException.invalid("모집 인원은 1~50명이에요");
        b.setSlots(in.slots());
        LocalDate applyBy = V4.date(in.applyBy(), "지원 마감일"), deliverBy = V4.date(in.deliverBy(), "제출 기한");
        if (applyBy.isBefore(Months.today())) throw ApiException.invalid("지원 마감일은 오늘 이후여야 해요");
        if (deliverBy.isBefore(applyBy)) throw ApiException.invalid("제출 기한은 지원 마감일 이후여야 해요");
        b.setApplyBy(applyBy);
        b.setDeliverBy(deliverBy);
        List<String> req = in.requirements() == null ? List.of() : in.requirements().stream().filter(s -> s != null && !s.isBlank()).map(String::trim).toList();
        if (req.size() > 10 || req.stream().anyMatch(s -> s.length() > 200)) throw ApiException.invalid("요구 사항은 10개, 한 줄 200자까지예요");
        b.setRequirements(new ArrayList<>(req));
        return view(briefs.save(b), uid);
    }

    @Transactional
    public BriefView close(long uid, long id) {
        SponsorBrief b = ownBrief(uid, id);
        b.setStatus("CLOSED");
        return view(b, uid);
    }

    @Transactional(readOnly = true)
    public List<ApplicationView> applications(long uid, long briefId) {
        ownBrief(uid, briefId);
        return apps.findByBriefIdOrderByIdAsc(briefId).stream().map(a -> view(a, uid)).toList();
    }

    /** 수락: ACCEPTED_UNPAID로 바꾸고(커밋), 컨트롤러가 402 PAYMENT_REQUIRED로 결제를 안내한다 */
    @Transactional
    public ApplicationView accept(long uid, long appId) {
        SponsorBrief.Application a = apps.findById(appId).orElseThrow(() -> ApiException.notFound("지원"));
        SponsorBrief b = ownBrief(uid, a.getBriefId());
        if ("ACCEPTED_UNPAID".equals(a.getStatus())) return view(a, uid);
        if (!"APPLIED".equals(a.getStatus())) throw ApiException.conflict("지원 상태에서만 수락할 수 있어요");
        checkSlot(b, a);
        a.setStatus("ACCEPTED_UNPAID");
        return view(a, uid);
    }

    private void checkSlot(SponsorBrief b, SponsorBrief.Application a) {
        long unpaid = apps.countByBriefIdAndStatus(b.getId(), "ACCEPTED_UNPAID") - ("ACCEPTED_UNPAID".equals(a.getStatus()) ? 1 : 0);
        if (b.getAcceptedCount() + unpaid >= b.getSlots()) throw V4.soldOut("모집 인원이 다 찼어요");
    }

    @Transactional
    public ApplicationView reject(long uid, long appId) {
        SponsorBrief.Application a = apps.findById(appId).orElseThrow(() -> ApiException.notFound("지원"));
        SponsorBrief b = ownBrief(uid, a.getBriefId());
        if (!"APPLIED".equals(a.getStatus()) && !"ACCEPTED_UNPAID".equals(a.getStatus())) throw ApiException.conflict("결제 전 지원만 거절할 수 있어요");
        a.setStatus("REJECTED");
        notifications.notify(a.getCreatorId(), "SPONSOR_STATUS", "협찬 지원 결과", null, "'{title}' · 이번에는 함께하지 못하게 됐어요", NotificationService.p("title", b.getTitle()), "/studio/sponsorships");
        return view(a, uid);
    }

    private SponsorBrief ownBrief(long uid, long id) {
        guard.requireBusiness(uid);
        return briefs.findById(id).filter(b -> b.getBrandId() == uid).orElseThrow(() -> ApiException.notFound("내 협찬 공고"));
    }

    // ───────── 크리에이터 ─────────

    @Transactional(readOnly = true)
    public RecipeService.PageResult<BriefView> market(long uid, String category, int page) {
        List<SponsorBrief> open = briefs.findByStatusOrderByIdDesc("OPEN").stream().filter(b -> "OPEN".equals(statusOf(b)))
                .filter(b -> category == null || category.isBlank() || category.equals(b.getCategory())).toList();
        int size = 20, p = Math.max(page, 0);
        return new RecipeService.PageResult<>(open.stream().skip((long) p * size).limit(size).map(b -> view(b, uid)).toList(), p, size, open.size());
    }

    @Transactional
    public ApplicationView apply(long uid, long briefId, ApplyInput in) {
        boolean creator = users.findById(uid).map(u -> u.roleList().contains("CREATOR")).orElse(false);
        if (!creator) throw ApiException.forbidden("크리에이터 계정에서 지원할 수 있어요");
        SponsorBrief b = briefs.findById(briefId).orElseThrow(() -> ApiException.notFound("협찬 공고"));
        if (b.getBrandId() == uid) throw ApiException.invalid("내 공고에는 지원할 수 없어요");
        if (!"OPEN".equals(statusOf(b))) throw ApiException.conflict("마감된 공고예요");
        if (apps.findByBriefIdAndCreatorId(briefId, uid).isPresent()) throw ApiException.conflict("이미 지원한 공고예요");
        List<Long> samples = in == null || in.sampleRecipeIds() == null ? List.of() : in.sampleRecipeIds().stream().distinct().toList();
        if (samples.size() > 3) throw ApiException.invalid("대표 레시피는 3개까지 고를 수 있어요");
        for (Long rid : samples)
            recipes.findById(rid).filter(r -> r.getCreatorId() == uid && "PUBLISHED".equals(r.getStatus()))
                    .orElseThrow(() -> ApiException.invalid("대표 레시피는 내 공개 레시피만 고를 수 있어요"));
        SponsorBrief.Application a = new SponsorBrief.Application();
        a.setBriefId(briefId); a.setCreatorId(uid); a.setPitch(V4.text(in == null ? null : in.pitch(), "제안", 1000));
        a.setSampleRecipeIds(String.join(",", samples.stream().map(String::valueOf).toList()));
        apps.save(a);
        String name = users.findById(uid).map(User::getDisplayName).orElse("크리에이터");
        notifications.notify(b.getBrandId(), "SPONSOR_APPLICATION", "협찬 지원이 들어왔어요", null, "'{title}' · {name}", NotificationService.p("title", b.getTitle(), "name", name), "/studio/briefs/" + briefId);
        return view(a, uid);
    }

    @Transactional(readOnly = true)
    public List<ApplicationView> mine(long uid) { return apps.findByCreatorIdOrderByIdDesc(uid).stream().map(a -> view(a, uid)).toList(); }

    /** 협찬 레시피 제출. 이미 공개된 레시피면 바로 완료, 아니면 검수 통과 때 완료 */
    @Transactional
    public ApplicationView deliver(long uid, long appId, Long recipeId) {
        SponsorBrief.Application a = apps.findById(appId).filter(x -> x.getCreatorId() == uid).orElseThrow(() -> ApiException.notFound("내 협찬"));
        if (!"ACCEPTED".equals(a.getStatus())) throw ApiException.conflict("결제가 끝난(ACCEPTED) 협찬만 레시피를 제출할 수 있어요");
        if (recipeId == null) throw ApiException.invalid("레시피를 골라 주세요");
        Recipe r = recipes.findById(recipeId).filter(x -> x.getCreatorId() == uid).orElseThrow(() -> ApiException.notFound("내 레시피"));
        if (Set.of("PRIVATE", "HIDDEN").contains(r.getStatus())) throw ApiException.invalid("공개할 수 있는 레시피만 제출할 수 있어요");
        if (r.getSponsorBriefId() != null && !r.getSponsorBriefId().equals(a.getBriefId())) throw ApiException.conflict("다른 협찬에 쓰인 레시피예요");
        SponsorBrief b = briefs.findById(a.getBriefId()).orElseThrow();
        r.setSponsorBriefId(b.getId());
        r.setSponsorBrand(users.findById(b.getBrandId()).map(User::getDisplayName).orElse("브랜드"));
        a.setDeliveredRecipeId(r.getId());
        a.setDeliveredAt(Instant.now());
        a.setStatus("DELIVERED");
        notifications.notify(b.getBrandId(), "SPONSOR_STATUS", "협찬 레시피가 제출됐어요", null, "'{title}' · 검수를 통과하면 공개돼요", NotificationService.p("title", r.getTitle()), "/studio/briefs/" + b.getId());
        if ("PUBLISHED".equals(r.getStatus())) complete(a, b);
        return view(a, uid);
    }

    /** 검수 통과(MasterController.approve)에서 부른다 */
    @Transactional
    public void onRecipeApproved(Recipe r) {
        for (SponsorBrief.Application a : apps.findByDeliveredRecipeIdAndStatus(r.getId(), "DELIVERED"))
            complete(a, briefs.findById(a.getBriefId()).orElseThrow());
    }

    private void complete(SponsorBrief.Application a, SponsorBrief b) {
        Purchase pu = purchases.findById(a.getPurchaseId()).orElseThrow(() -> ApiException.conflict("협찬비 결제를 찾을 수 없어요"));
        if (pu.isRefunded()) throw ApiException.conflict("환불된 협찬이에요");
        long supply = pu.getGross() - pu.getVat();
        long share = MoneyCalculator.pct(supply, V4.SPONSOR_CREATOR_SHARE);
        String ref = "SPONSORSHIP:" + a.getId();
        ledger.txn(ref, "브랜드 협찬 완료 · " + b.getTitle())
                .debit("DEFERRED_REVENUE:SPONSORSHIP", supply)
                .credit("CREATOR_PAYABLE:" + a.getCreatorId(), share)
                .credit("REVENUE:SPONSORSHIP_FEE", supply - share)
                .post();
        earnings.save(new EarningLine(a.getCreatorId(), Months.currentYm(), Stream.SPONSORSHIP, share, false, ref,
                "브랜드 협찬 · " + b.getTitle() + " · 협찬비 공급가 " + supply + "원 × 85%"));
        a.setStatus("COMPLETED");
        a.setCompletedAt(Instant.now());
        notifications.notify(a.getCreatorId(), "SPONSOR_STATUS", "협찬이 완료됐어요", null, "'{title}' · 다음 정산에 {amount}원이 들어가요", NotificationService.p("title", b.getTitle(), "amount", share), "/studio/sponsorships");
        notifications.notify(b.getBrandId(), "SPONSOR_STATUS", "협찬 레시피가 공개됐어요", null, "'{title}' · '광고' 표시와 함께 공개됐어요", NotificationService.p("title", b.getTitle()), "/studio/briefs/" + b.getId());
    }

    // ───────── 결제(SPONSORSHIP) — PaymentService에서 부른다 ─────────

    @Transactional(readOnly = true)
    public Quote quote(long uid, Long appId) {
        if (appId == null) throw ApiException.invalid("applicationId가 필요해요");
        SponsorBrief.Application a = apps.findById(appId).orElseThrow(() -> ApiException.notFound("지원"));
        SponsorBrief b = ownBrief(uid, a.getBriefId());
        if (!"APPLIED".equals(a.getStatus()) && !"ACCEPTED_UNPAID".equals(a.getStatus())) throw ApiException.conflict("결제할 수 없는 지원이에요(" + a.getStatus() + ")");
        checkSlot(b, a);
        String creator = users.findById(a.getCreatorId()).map(User::getDisplayName).orElse("크리에이터");
        return new Quote("협찬비 · " + b.getTitle() + " · " + creator, b.getFeeKrw());
    }

    @Transactional
    public Purchase fulfill(long uid, Long appId, long expected, String externalId, String orderNo) {
        SponsorBrief.Application a0 = apps.findById(appId == null ? -1 : appId).orElseThrow(() -> ApiException.notFound("지원"));
        SponsorBrief b = briefs.lockById(a0.getBriefId()).orElseThrow();
        Quote q = quote(uid, appId);
        if (q.amount() != expected) throw ApiException.conflict("그사이 협찬비가 바뀌었어요. 다시 결제해 주세요");
        var m = MoneyCalculator.consumer(q.amount(), "WEB_PG", policy.current());
        Purchase pu = new Purchase();
        pu.setUserId(uid); pu.setKind("SPONSORSHIP"); pu.setChannel("WEB_PG");
        pu.setGross(m.gross()); pu.setVat(m.vat()); pu.setChannelFee(m.channelFee()); pu.setNet(m.net());
        pu.setExternalId(externalId == null ? "sponsorship-" + UUID.randomUUID() : externalId);
        pu.setPaidAt(Instant.now()); pu.setYm(Months.ym(pu.getPaidAt()));
        pu.setTargetId(appId); pu.setPayeeId(a0.getCreatorId()); pu.setPaymentOrderNo(orderNo);
        purchases.save(pu);
        ledger.txn("PURCHASE:" + pu.getId(), "브랜드 협찬비 선수금(WEB_PG)")
                .debit("CASH", m.gross() - m.channelFee())
                .debit("CHANNEL_FEE", m.channelFee())
                .credit("VAT_PAYABLE", m.vat())
                .credit("DEFERRED_REVENUE:SPONSORSHIP", m.gross() - m.vat())
                .post();
        a0.setStatus("ACCEPTED");
        a0.setPurchaseId(pu.getId());
        a0.setPaymentOrderNo(orderNo);
        b.setAcceptedCount(b.getAcceptedCount() + 1);
        notifications.notify(a0.getCreatorId(), "SPONSOR_STATUS", "협찬이 확정됐어요", null,
                "'{title}' · {date}까지 협찬 레시피를 제출해 주세요", NotificationService.p("title", b.getTitle(), "date", b.getDeliverBy()), "/studio/sponsorships");
        return pu;
    }

    /** 결제 취소·기한 초과 환불: 선수금을 지우고(REFUND) 지원을 CANCELED로. 완료(정산)된 협찬은 취소하지 않는다 */
    @Transactional
    public void reverse(Purchase pu, String reason) {
        if (pu.isRefunded()) return;
        SponsorBrief.Application a = apps.findById(pu.getTargetId()).orElseThrow(() -> ApiException.notFound("지원"));
        if ("COMPLETED".equals(a.getStatus())) throw ApiException.conflict("정산이 끝난 협찬은 결제를 취소할 수 없어요");
        pu.setRefunded(true);
        pu.setRefundedAt(Instant.now());
        ledger.txn("REFUND:" + pu.getId(), "협찬비 환불 · " + reason)
                .debit("VAT_PAYABLE", pu.getVat())
                .debit("DEFERRED_REVENUE:SPONSORSHIP", pu.getGross() - pu.getVat())
                .credit("CASH", pu.getGross() - pu.getChannelFee())
                .credit("CHANNEL_FEE", pu.getChannelFee())
                .post();
        SponsorBrief b = briefs.findById(a.getBriefId()).orElseThrow();
        if (Set.of("ACCEPTED", "DELIVERED").contains(a.getStatus())) b.setAcceptedCount(Math.max(0, b.getAcceptedCount() - 1));
        a.setStatus("CANCELED");
        notifications.notify(a.getCreatorId(), "SPONSOR_STATUS", "협찬이 취소됐어요", null, "'{title}' · {reason}", NotificationService.p("title", b.getTitle(), "reason", reason), "/studio/sponsorships");
        notifications.notify(b.getBrandId(), "SPONSOR_STATUS", "협찬비가 환불돼요", null, "'{title}' · {reason}", NotificationService.p("title", b.getTitle(), "reason", reason), "/studio/briefs/" + b.getId());
    }

    /** 제출 기한이 지났는데 레시피를 내지 않은(ACCEPTED) 협찬의 결제 주문번호 */
    @Transactional(readOnly = true)
    public List<String> overdue(LocalDate today) {
        List<String> out = new ArrayList<>();
        for (SponsorBrief.Application a : apps.findByStatus("ACCEPTED")) {
            SponsorBrief b = briefs.findById(a.getBriefId()).orElse(null);
            if (b != null && today.isAfter(b.getDeliverBy()) && a.getPaymentOrderNo() != null) out.add(a.getPaymentOrderNo());
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<ApplicationView> masterList() { return apps.findAllByOrderByIdDesc().stream().map(a -> view(a, null)).toList(); }

    /** 브랜드 분석용: 그해 협찬비 결제액(환불 제외) */
    @Transactional(readOnly = true)
    public long spend(long brandId, String year) {
        long sum = 0;
        for (SponsorBrief b : briefs.findByBrandIdOrderByIdDesc(brandId))
            for (SponsorBrief.Application a : apps.findByBriefIdOrderByIdAsc(b.getId()))
                if (a.getPurchaseId() != null) {
                    Purchase pu = purchases.findById(a.getPurchaseId()).orElse(null);
                    if (pu != null && !pu.isRefunded() && pu.getYm().startsWith(year)) sum += pu.getGross();
                }
        return sum;
    }
}
