package com.sotdam.api.promo;

import com.sotdam.api.b2b.B2b;
import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.CommerceService;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.market.V4;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A2 성과형 판촉 쿠폰.
 *  사업자: 자기 상품에 쿠폰(할인액·최소 수량·수량·기간) → 마스터 승인 → 레시피 재료·상품 화면에서 사용자가 받기(1인 1장, 수량 소진 409 SOLD_OUT)
 *  주문(ORDER checkout couponIds): 할인액은 판매자 부담, 쿠폰이 쓰인 판매자 주문 금액(할인 후)의 5%를 성과 수수료로 정산에서 차감(REVENUE:PROMO_FEE)
 *  전통주 등 성인 상품의 쿠폰은 성인 인증 사용자만 보고 받는다.
 */
@Service
public class PromotionService {
    public record PromotionView(long id, RecipeDtos.CreatorSummary brand, CommerceController.ProductView product, String title, long discountKrw,
                                int minQty, String startsAt, String endsAt, int remaining, boolean claimedByMe, String status, Integer quantity) {}

    public record PromotionInput(Long productId, String title, Long discountKrw, Integer minQty, Integer quantity, String startsAt, String endsAt) {}

    public record MyCoupon(long id, PromotionView promotion, String claimedAt, String expiresAt, String usedAt, String orderNo) {}

    public record Daily(String date, long claims, long redemptions, long salesKrw) {}

    public record Report(long promotionId, long impressions, long claims, long redemptions, long salesKrw, long discountKrw, long feeKrw, Double roas,
                         List<Daily> daily) {}

    /** 주문에 쓸 쿠폰: 상품 id → 쿠폰·할인액 */
    public record Applied(Map<Long, Promotion.Coupon> coupons, Map<Long, Long> discounts) {
        public static final Applied NONE = new Applied(Map.of(), Map.of());
        public long discount(long productId) { return discounts.getOrDefault(productId, 0L); }
        public long total() { return discounts.values().stream().mapToLong(Long::longValue).sum(); }
    }

    private final Promotion.Repo promos;
    private final Promotion.CouponRepo coupons;
    private final CommerceRepos.Products products;
    private final RecipeRepository recipes;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final B2b.Guard guard;
    private final NotificationService notifications;

    public PromotionService(Promotion.Repo promos, Promotion.CouponRepo coupons, CommerceRepos.Products products, RecipeRepository recipes,
                            RecipeMapper mapper, UserRepository users, B2b.Guard guard, NotificationService notifications) {
        this.promos = promos;
        this.coupons = coupons;
        this.products = products;
        this.recipes = recipes;
        this.mapper = mapper;
        this.users = users;
        this.guard = guard;
        this.notifications = notifications;
    }

    PromotionView view(Promotion p, Long uid, boolean withQuantity) {
        Product pr = products.findById(p.getProductId()).orElse(null);
        boolean claimed = uid != null && coupons.findByPromotionIdAndUserId(p.getId(), uid).isPresent();
        return new PromotionView(p.getId(), mapper.creator(p.getBrandId()), pr == null ? null : CommerceController.ProductView.of(pr, mapper.creator(pr.getSellerId())),
                p.getTitle(), p.getDiscountKrw(), p.getMinQty(), p.getStartsAt().toString(), p.getEndsAt().toString(), p.remaining(), claimed,
                p.statusAt(Instant.now()), withQuantity ? p.getQuantity() : null);
    }

    static boolean adultProduct(Product p) { return p.isAdultOnly() || "TRADITIONAL_LIQUOR".equals(p.getCategory()); }

    private boolean adult(Long uid) { return uid != null && users.findById(uid).map(User::isAdultVerified).orElse(false); }

    // ───────── 사용자 ─────────

    /** productId 또는 recipeId(그 레시피에 연결된 상품·재료 사전으로 맞는 상품)의 진행 중 쿠폰. 노출 수를 센다 */
    @Transactional
    public List<PromotionView> list(Long productId, Long recipeId, Long uid) {
        Instant now = Instant.now();
        boolean adult = adult(uid);
        List<Long> productIds;
        if (productId != null) productIds = List.of(productId);
        else if (recipeId != null) {
            Recipe r = recipes.findById(recipeId).orElseThrow(() -> ApiException.notFound("레시피"));
            Set<String> slugs = new HashSet<>(List.of(r.getIngredientSlugs() == null ? new String[0] : r.getIngredientSlugs().split("[|]")));
            slugs.remove("");
            productIds = products.findByActiveTrueOrderByIdDesc().stream()
                    .filter(p -> p.recipeIdList().contains(recipeId) || (p.getIngredientSlug() != null && slugs.contains(p.getIngredientSlug())))
                    .map(Product::getId).toList();
        } else productIds = products.findByActiveTrueOrderByIdDesc().stream().map(Product::getId).toList();
        if (productIds.isEmpty()) return List.of();
        List<Promotion> live = promos.findByStatusAndProductIdIn("ACTIVE", productIds).stream().filter(p -> p.liveAt(now))
                .filter(p -> products.findById(p.getProductId()).filter(Product::isActive).filter(pr -> adult || !adultProduct(pr)).isPresent())
                .toList();
        if (!live.isEmpty()) promos.addImpression(live.stream().map(Promotion::getId).toList());
        return live.stream().map(p -> view(p, uid, false)).toList();
    }

    @Transactional
    public MyCoupon claim(long promotionId, long uid) {
        Instant now = Instant.now();
        Promotion p = promos.lockById(promotionId).orElseThrow(() -> ApiException.notFound("쿠폰"));
        Product pr = products.findById(p.getProductId()).filter(Product::isActive).orElseThrow(() -> ApiException.notFound("상품"));
        if (adultProduct(pr) && !adult(uid)) throw ApiException.adultRequired();
        if (!p.liveAt(now)) throw ApiException.conflict("지금은 받을 수 없는 쿠폰이에요");
        if (coupons.findByPromotionIdAndUserId(promotionId, uid).isPresent()) throw ApiException.conflict("이미 받은 쿠폰이에요(1인 1장)");
        if (p.remaining() <= 0) throw V4.soldOut("쿠폰이 모두 나갔어요");
        p.setClaimed(p.getClaimed() + 1);
        Promotion.Coupon c = new Promotion.Coupon();
        c.setPromotionId(promotionId); c.setUserId(uid); c.setClaimedAt(now); c.setExpiresAt(p.getEndsAt());
        coupons.save(c);
        return myCoupon(c, p, uid);
    }

    @Transactional(readOnly = true)
    public List<MyCoupon> myCoupons(long uid, String status) {
        Instant now = Instant.now();
        boolean usable = !"ALL".equals(status);
        List<MyCoupon> out = new ArrayList<>();
        for (Promotion.Coupon c : coupons.findByUserIdOrderByClaimedAtDesc(uid)) {
            Promotion p = promos.findById(c.getPromotionId()).orElse(null);
            if (p == null) continue;
            if (usable && (c.getUsedAt() != null || !now.isBefore(c.getExpiresAt()) || !p.liveAt(now))) continue;
            out.add(myCoupon(c, p, uid));
        }
        return out;
    }

    private MyCoupon myCoupon(Promotion.Coupon c, Promotion p, long uid) {
        return new MyCoupon(c.getId(), view(p, uid, false), c.getClaimedAt().toString(), c.getExpiresAt().toString(),
                c.getUsedAt() == null ? null : c.getUsedAt().toString(), c.getOrderNo());
    }

    // ───────── 주문에 적용(CommerceService가 부른다) ─────────

    /** 쿠폰 검사·할인액 계산(저장하지 않는다). 할인액은 그 상품 줄 금액을 넘지 않는다 */
    @Transactional(readOnly = true)
    public Applied resolve(long uid, List<CommerceService.Item> items, List<Long> couponIds) {
        if (couponIds == null || couponIds.isEmpty()) return Applied.NONE;
        if (couponIds.size() > 10) throw ApiException.invalid("쿠폰은 한 번에 10장까지 쓸 수 있어요");
        Instant now = Instant.now();
        Map<Long, Promotion.Coupon> byProduct = new LinkedHashMap<>();
        Map<Long, Long> discounts = new LinkedHashMap<>();
        for (Long id : new java.util.LinkedHashSet<>(couponIds)) {
            Promotion.Coupon c = coupons.findById(id).filter(x -> x.getUserId() == uid).orElseThrow(() -> ApiException.notFound("쿠폰"));
            if (c.getUsedAt() != null) throw ApiException.conflict("이미 쓴 쿠폰이에요");
            if (!now.isBefore(c.getExpiresAt())) throw ApiException.invalid("기간이 지난 쿠폰이에요");
            Promotion p = promos.findById(c.getPromotionId()).orElseThrow(() -> ApiException.notFound("쿠폰"));
            if (!p.liveAt(now)) throw ApiException.invalid("지금은 쓸 수 없는 쿠폰이에요");
            CommerceService.Item it = items == null ? null : items.stream().filter(x -> x.productId() == p.getProductId()).findFirst().orElse(null);
            if (it == null) throw ApiException.invalid("쿠폰 상품을 장바구니에 담아 주세요: " + p.getTitle());
            if (it.qty() < p.getMinQty()) throw ApiException.invalid("'" + p.getTitle() + "' 쿠폰은 " + p.getMinQty() + "개 이상 살 때 쓸 수 있어요");
            if (byProduct.containsKey(p.getProductId())) throw ApiException.invalid("한 상품에는 쿠폰 1장만 쓸 수 있어요");
            Product pr = products.findById(p.getProductId()).orElseThrow(() -> ApiException.notFound("상품"));
            byProduct.put(p.getProductId(), c);
            discounts.put(p.getProductId(), Math.min(p.getDiscountKrw(), pr.getPriceKrw() * it.qty()));
        }
        return new Applied(byProduct, discounts);
    }

    /** 사용 기록(주문 이행 때). 성과 수수료·주문 금액은 판매자 주문당 한 번(첫 쿠폰에) 남긴다 */
    @Transactional
    public void markUsed(Promotion.Coupon coupon, String orderNo, long shopOrderId, long discount, long orderAmount, long fee) {
        Promotion.Coupon c = coupons.findById(coupon.getId()).orElseThrow();
        if (c.getUsedAt() != null) throw ApiException.conflict("이미 쓴 쿠폰이에요");
        c.setUsedAt(Instant.now()); c.setOrderNo(orderNo); c.setShopOrderId(shopOrderId);
        c.setDiscountKrw(discount); c.setOrderAmount(orderAmount); c.setFeeKrw(fee);
    }

    /** 주문 결제 취소 → 쿠폰을 다시 쓸 수 있게 */
    @Transactional
    public void release(String orderNo) {
        if (orderNo == null) return;
        for (Promotion.Coupon c : coupons.findByOrderNo(orderNo)) {
            c.setUsedAt(null); c.setOrderNo(null); c.setShopOrderId(null); c.setOrderAmount(0); c.setDiscountKrw(0); c.setFeeKrw(0);
        }
    }

    // ───────── 스튜디오(사업자) ─────────

    @Transactional(readOnly = true)
    public List<PromotionView> studioList(long uid) {
        guard.requireBusiness(uid);
        return promos.findByBrandIdOrderByIdDesc(uid).stream().map(p -> view(p, uid, true)).toList();
    }

    @Transactional
    public PromotionView create(long uid, PromotionInput in) {
        guard.requireBusiness(uid);
        if (in == null || in.productId() == null) throw ApiException.invalid("쿠폰을 낼 상품을 골라 주세요");
        Product pr = products.findById(in.productId()).filter(x -> x.getSellerId() == uid).orElseThrow(() -> ApiException.notFound("내 상품"));
        if (!pr.isActive() || !"APPROVED".equals(pr.getReviewStatus())) throw ApiException.conflict("입점 심사를 통과한 판매 중 상품에만 쿠폰을 낼 수 있어요");
        long discount = in.discountKrw() == null ? 0 : in.discountKrw();
        if (discount < 500 || discount >= pr.getPriceKrw()) throw ApiException.invalid("할인액은 500원 이상, 상품 가격보다 작아야 해요");
        int minQty = in.minQty() == null ? 1 : in.minQty();
        if (minQty < 1 || minQty > 99) throw ApiException.invalid("최소 수량은 1~99개예요");
        if (in.quantity() == null || in.quantity() < 1 || in.quantity() > 100_000) throw ApiException.invalid("쿠폰 수량은 1~100,000장이에요");
        Instant starts = V4.instant(in.startsAt(), false, "시작일"), ends = V4.instant(in.endsAt(), true, "종료일");
        if (!ends.isAfter(starts) || !ends.isAfter(Instant.now())) throw ApiException.invalid("종료일은 시작일과 지금보다 뒤여야 해요");
        if (ends.isAfter(starts.plus(Duration.ofDays(92)))) throw ApiException.invalid("쿠폰 기간은 최대 3개월이에요");
        Promotion p = new Promotion();
        p.setBrandId(uid); p.setProductId(pr.getId()); p.setTitle(V4.text(in.title(), "쿠폰 이름", 80)); p.setDiscountKrw(discount);
        p.setMinQty(minQty); p.setQuantity(in.quantity()); p.setStartsAt(starts); p.setEndsAt(ends); p.setStatus("PENDING");
        return view(promos.save(p), uid, true);
    }

    @Transactional
    public PromotionView pause(long uid, long id, boolean paused) {
        guard.requireBusiness(uid);
        Promotion p = promos.findById(id).filter(x -> x.getBrandId() == uid).orElseThrow(() -> ApiException.notFound("내 쿠폰"));
        String st = p.statusAt(Instant.now());
        if (paused && "ACTIVE".equals(st)) p.setStatus("PAUSED");
        else if (!paused && "PAUSED".equals(st)) p.setStatus("ACTIVE");
        else throw ApiException.conflict(paused ? "진행 중인 쿠폰만 멈출 수 있어요" : "멈춘 쿠폰만 다시 시작할 수 있어요");
        return view(p, uid, true);
    }

    @Transactional(readOnly = true)
    public Report report(long uid, long id) {
        Promotion p = promos.findById(id).filter(x -> x.getBrandId() == uid).orElseThrow(() -> ApiException.notFound("내 쿠폰"));
        long claims = 0, redemptions = 0, sales = 0, discount = 0, fee = 0;
        Map<LocalDate, long[]> daily = new TreeMap<>();
        for (Promotion.Coupon c : coupons.findByPromotionIdOrderByClaimedAtAsc(id)) {
            claims++;
            daily.computeIfAbsent(c.getClaimedAt().atZone(Months.KST).toLocalDate(), k -> new long[3])[0]++;
            if (c.getUsedAt() != null) {
                redemptions++;
                sales += c.getOrderAmount(); discount += c.getDiscountKrw(); fee += c.getFeeKrw();
                long[] d = daily.computeIfAbsent(c.getUsedAt().atZone(Months.KST).toLocalDate(), k -> new long[3]);
                d[1]++;
                d[2] += c.getOrderAmount();
            }
        }
        long spend = discount + fee; // 판매자 부담: 할인액 + 성과 수수료
        Double roas = spend == 0 ? null : Math.round(sales * 100.0 / spend) / 100.0;
        List<Daily> days = daily.entrySet().stream().map(e -> new Daily(e.getKey().toString(), e.getValue()[0], e.getValue()[1], e.getValue()[2])).toList();
        return new Report(id, p.getImpressions(), claims, redemptions, sales, discount, fee, roas, days);
    }

    // ───────── 마스터 ─────────

    @Transactional(readOnly = true)
    public List<PromotionView> masterList(String status) {
        List<Promotion> list = status == null || status.isBlank() ? promos.findAllByOrderByIdDesc() : promos.findByStatusOrderByIdDesc(status);
        return list.stream().map(p -> view(p, null, true)).toList();
    }

    @Transactional
    public PromotionView review(long id, boolean approve) {
        Promotion p = promos.findById(id).orElseThrow(() -> ApiException.notFound("쿠폰"));
        if (!"PENDING".equals(p.getStatus())) throw ApiException.conflict("심사 대기 중인 쿠폰이 아니에요");
        p.setStatus(approve ? "ACTIVE" : "REJECTED");
        notifications.notify(p.getBrandId(), approve ? "CAMPAIGN_APPROVED" : "CAMPAIGN_REJECTED", approve ? "판촉 쿠폰이 시작됐어요" : "판촉 쿠폰이 승인되지 않았어요", null,
                approve ? "'{title}' · 레시피와 상품 화면에 나와요" : "'{title}' · 할인 조건과 상품 정보를 확인해 주세요", NotificationService.p("title", p.getTitle()), "/studio/promotions");
        return view(p, null, true);
    }

    // ───────── 만료 임박 알림(스케줄러) ─────────

    /** 24시간 안에 끝나는 안 쓴 쿠폰에 COUPON_EXPIRING(쿠폰당 한 번). 돌려준 값 = 보낸 수 */
    @Transactional
    public int notifyExpiring(Instant now) {
        int sent = 0;
        for (Promotion.Coupon c : coupons.expiring(now, now.plus(Duration.ofHours(24)))) {
            Promotion p = promos.findById(c.getPromotionId()).orElse(null);
            c.setExpiringNotified(true);
            if (p == null || !p.liveAt(now)) continue;
            notifications.notify(c.getUserId(), "COUPON_EXPIRING", "쿠폰이 곧 끝나요", null, "'{title}' · 내일 이 시간 전에 써 주세요", NotificationService.p("title", p.getTitle()), "/me/coupons");
            sent++;
        }
        return sent;
    }

    /** 브랜드 분석용: 그해 쿠폰 집행액(할인액 + 성과 수수료) */
    @Transactional(readOnly = true)
    public long spend(long brandId, Instant from, Instant to) {
        return coupons.usedByBrand(brandId, from, to).stream().mapToLong(c -> c.getDiscountKrw() + c.getFeeKrw()).sum();
    }
}
