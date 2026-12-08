package com.sotdam.api.commerce;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.EngagementRepository;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.RevenuePolicy;
import com.sotdam.api.revenue.Stream;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 통신판매중개형 커머스(자체 재고 없음 — 직매입 스토어가 문을 닫은 리스크를 피한다).
 *  수수료 = 결제액 × (카테고리 수수료율 − 파트너 프로 할인), PG 수수료는 플랫폼 부담(수수료에 포함)
 *  판매자 정산 = 결제액 − 수수료
 *  레시피 기여: 구매자가 최근 N일 안에 그 레시피를 봤거나 요리했을 때, 수수료 공급가 × 기여 배분율을 레시피 크리에이터에게
 */
@Service
public class CommerceService {
    public record Item(long productId, int qty) {}
    public record Result(long orderId, long amountKrw) {}

    private final CommerceRepos.Products products;
    private final CommerceRepos.Orders orders;
    private final PolicyService policy;
    private final LedgerService ledger;
    private final EarningLineRepository earnings;
    private final RecipeRepository recipes;
    private final EngagementRepository engagements;
    private final CreatorProfileRepository profiles;
    private final UserRepository users;
    private final com.sotdam.api.notify.NotificationService notifications;
    private final com.sotdam.api.revenue.ReversalService reversals;

    public CommerceService(CommerceRepos.Products products, CommerceRepos.Orders orders, PolicyService policy, LedgerService ledger,
                           EarningLineRepository earnings, RecipeRepository recipes, EngagementRepository engagements,
                           CreatorProfileRepository profiles, UserRepository users,
                           com.sotdam.api.notify.NotificationService notifications, com.sotdam.api.revenue.ReversalService reversals) {
        this.notifications = notifications;
        this.reversals = reversals;
        this.products = products;
        this.orders = orders;
        this.policy = policy;
        this.ledger = ledger;
        this.earnings = earnings;
        this.recipes = recipes;
        this.engagements = engagements;
        this.profiles = profiles;
        this.users = users;
    }

    public record Quote(long amountKrw, String orderName) {}

    /** v4(S1) 판촉 쿠폰 — 순환 의존을 피하려고 필드 주입 */
    @org.springframework.beans.factory.annotation.Autowired
    private com.sotdam.api.promo.PromotionService promotions;

    /** 결제 전 검사·금액 계산(재고를 줄이지 않는다) */
    @Transactional(readOnly = true)
    public Quote quote(long buyerId, List<Item> items) { return quote(buyerId, items, null); }

    /** v4: couponIds(받은 판촉 쿠폰)의 할인액을 뺀 금액 */
    @Transactional(readOnly = true)
    public Quote quote(long buyerId, List<Item> items, List<Long> couponIds) {
        User buyer = users.findById(buyerId).orElseThrow(ApiException::unauthorized);
        long total = 0;
        String first = null;
        for (Item it : checkedItems(items)) {
            Product pr = checkProduct(buyer, it);
            total += pr.getPriceKrw() * it.qty();
            if (first == null) first = pr.getTitle();
        }
        total -= promotions.resolve(buyerId, items, couponIds).total();
        return new Quote(total, items.size() == 1 ? first : first + " 외 " + (items.size() - 1) + "건");
    }

    private static List<Item> checkedItems(List<Item> items) {
        if (items == null || items.isEmpty()) throw ApiException.invalid("담은 상품이 없어요");
        if (items.size() > 30) throw ApiException.invalid("한 번에 30종류까지 주문할 수 있어요");
        for (Item it : items) if (it.qty() < 1 || it.qty() > 99) throw ApiException.invalid("수량은 1~99개예요");
        if (items.stream().map(Item::productId).distinct().count() != items.size()) throw ApiException.invalid("같은 상품은 한 줄로 담아 주세요");
        return items;
    }

    private Product checkProduct(User buyer, Item it) {
        Product pr = products.findById(it.productId()).filter(Product::isActive).orElseThrow(() -> ApiException.notFound("상품"));
        if (pr.isAdultOnly() && !buyer.isAdultVerified()) throw ApiException.adultRequired();
        if (pr.getStock() < it.qty()) throw ApiException.conflict("'" + pr.getTitle() + "' 재고가 부족해요");
        if ("TRADITIONAL_LIQUOR".equals(pr.getCategory())) {
            CreatorProfile seller = profiles.findById(pr.getSellerId()).orElse(null);
            if (seller == null || seller.getLiquorLicense() == null || seller.getLiquorLicense().isBlank())
                throw ApiException.forbidden("전통주 통신판매 자격이 확인되지 않은 판매자예요");
        }
        return pr;
    }

    @Transactional
    public Result order(long buyerId, List<Item> items, Long attributionRecipeId) { return order(buyerId, items, attributionRecipeId, null); }

    @Transactional
    public Result order(long buyerId, List<Item> items, Long attributionRecipeId, String paymentOrderNo) {
        return order(buyerId, items, attributionRecipeId, paymentOrderNo, null);
    }

    /**
     * v4 couponIds: 쿠폰 상품 줄에서 할인액을 뺀다(판매자 부담). 쿠폰이 쓰인 판매자 주문은 결제액(할인 후)의 5%를
     * 성과 수수료(REVENUE:PROMO_FEE, 부가세 포함 금액으로 보고 공급가·VAT를 나눈다)로 판매자 정산에서 차감한다.
     */
    @Transactional
    public Result order(long buyerId, List<Item> items, Long attributionRecipeId, String paymentOrderNo, List<Long> couponIds) {
        User buyer = users.findById(buyerId).orElseThrow(ApiException::unauthorized);
        RevenuePolicy p = policy.current();
        var applied = promotions.resolve(buyerId, items, couponIds);
        Map<Long, List<Object[]>> bySeller = new LinkedHashMap<>();
        for (Item it : checkedItems(items)) {
            Product pr = checkProduct(buyer, it);
            pr.setStock(pr.getStock() - it.qty());
            bySeller.computeIfAbsent(pr.getSellerId(), k -> new ArrayList<>()).add(new Object[]{pr, it.qty()});
        }

        Long attrCreator = resolveAttribution(buyerId, attributionRecipeId, p);
        long total = 0;
        Long firstOrderId = null;
        for (var entry : bySeller.entrySet()) {
            long sellerId = entry.getKey();
            boolean partnerPro = profiles.findById(sellerId).map(CreatorProfile::isPartnerPro).orElse(false);
            long amount = 0, commission = 0;
            StringBuilder desc = new StringBuilder();
            StringBuilder productLines = new StringBuilder("|");
            for (Object[] row : entry.getValue()) {
                Product pr = (Product) row[0];
                int qty = (int) row[1];
                long line = pr.getPriceKrw() * qty - applied.discount(pr.getId());
                BigDecimal rate = p.commission(pr.getCategory());
                if (partnerPro) rate = rate.subtract(p.partnerProCommissionDiscount());
                amount += line;
                commission += MoneyCalculator.pct(line, rate);
                if (!desc.isEmpty()) desc.append(", ");
                desc.append(pr.getTitle()).append(" ×").append(qty);
                productLines.append(pr.getId()).append(':').append(qty).append(':').append(line).append('|');
            }
            long pgFee = MoneyCalculator.pct(amount, p.channelFee("WEB_PG"));
            long commissionSupply = MoneyCalculator.supplyOf(commission, p.vatRate());
            long commissionVat = commission - commissionSupply;
            List<com.sotdam.api.promo.Promotion.Coupon> used = entry.getValue().stream()
                    .map(row -> applied.coupons().get(((Product) row[0]).getId())).filter(java.util.Objects::nonNull).toList();
            long promoFee = used.isEmpty() ? 0 : MoneyCalculator.pct(amount, com.sotdam.api.market.V4.PROMO_FEE_RATE);
            long promoSupply = MoneyCalculator.supplyOf(promoFee, p.vatRate());
            long promoVat = promoFee - promoSupply;
            long sellerNet = amount - commission - promoFee;
            boolean attributed = attrCreator != null && attrCreator != sellerId && attrCreator != buyerId;
            long attribution = attributed ? MoneyCalculator.pct(commissionSupply, p.attributionShareOfCommission()) : 0;

            ShopOrder o = new ShopOrder();
            o.setBuyerId(buyerId); o.setSellerId(sellerId); o.setItemsDesc(desc.toString()); o.setAmount(amount);
            o.setCommission(commission); o.setSellerNet(sellerNet); o.setPgFee(pgFee); o.setStatus("PAID"); o.setPaymentOrderNo(paymentOrderNo);
            o.setAttributionRecipeId(attributed ? attributionRecipeId : null); o.setAttributionCreatorId(attributed ? attrCreator : null);
            if (productLines.length() <= 1000) o.setProductLines(productLines.toString());
            o.setYm(Months.ym(o.getCreatedAt()));
            orders.save(o);
            if (firstOrderId == null) firstOrderId = o.getId();

            ledger.txn("ORDER:" + o.getId(), "커머스 주문 중개")
                    .debit("CASH", amount - pgFee)
                    .debit("CHANNEL_FEE", pgFee)
                    .credit("CREATOR_PAYABLE:" + sellerId, sellerNet)
                    .credit("VAT_PAYABLE", commissionVat + promoVat)
                    .credit("REVENUE:COMMERCE", commissionSupply)
                    .credit("REVENUE:PROMO_FEE", promoSupply)
                    .debit("CREATOR_COST:COMMERCE_ATTRIBUTION", attribution)
                    .credit("CREATOR_PAYABLE:" + attrCreator, attribution)
                    .post();
            earnings.save(new EarningLine(sellerId, o.getYm(), Stream.COMMERCE_SALE, sellerNet, false, "ORDER:" + o.getId(),
                    "상품 판매 " + amount + "원 − 수수료 " + commission + "원" + (promoFee > 0 ? " − 판촉 쿠폰 성과 수수료 " + promoFee + "원" : "")));
            for (int i = 0; i < used.size(); i++) {
                var c = used.get(i);
                long pid = applied.coupons().entrySet().stream().filter(e -> e.getValue() == c).findFirst().orElseThrow().getKey();
                promotions.markUsed(c, paymentOrderNo, o.getId(), applied.discount(pid), i == 0 ? amount : 0, i == 0 ? promoFee : 0);
            }
            if (attribution > 0)
                earnings.save(new EarningLine(attrCreator, o.getYm(), Stream.COMMERCE_ATTRIBUTION, attribution, false, "ORDER:" + o.getId(),
                        "레시피 재료 구매 기여 · 수수료 공급가 " + commissionSupply + "원의 " + p.attributionShareOfCommission().movePointRight(2).stripTrailingZeros().toPlainString() + "%"));
            total += amount;
            notifications.notify(sellerId, "NEW_ORDER", "새 주문이 들어왔어요", null, "{items} · {amount}원", com.sotdam.api.notify.NotificationService.p("items", desc, "amount", amount), "/studio/orders");
        }
        notifications.notify(buyerId, "ORDER_PAID", "주문이 완료됐어요", null, "{amount}원 결제 · 판매자가 곧 보내 드려요", com.sotdam.api.notify.NotificationService.p("amount", total), "/me/payments");
        return new Result(firstOrderId, total);
    }

    /** 결제 취소에 따른 주문 취소: 재고 복구 + 원장 역분개 + 판매자·기여 수익 회수 */
    @Transactional
    public void cancelByPaymentOrderNo(String orderNo, List<Item> items, String reason) {
        boolean any = false;
        for (ShopOrder o : orders.findByPaymentOrderNo(orderNo)) {
            if (!"PAID".equals(o.getStatus())) continue;
            any = true;
            o.setStatus("CANCELED");
            o.setCanceledAt(Instant.now());
            reversals.reverse("ORDER:" + o.getId(), "커머스 주문 취소 · " + reason);
            notifications.notify(o.getSellerId(), "PAYMENT_CANCELED", "주문이 취소됐어요", null, "{items} · {reason}", com.sotdam.api.notify.NotificationService.p("items", o.getItemsDesc(), "reason", reason), "/studio/orders");
        }
        if (any && items != null) for (Item it : items) products.findById(it.productId()).ifPresent(pr -> pr.setStock(pr.getStock() + it.qty()));
        if (any) promotions.release(orderNo); // v4: 쓴 쿠폰을 되돌린다
    }

    public record MyOrder(long id, String createdAt, String seller, String items, long amountKrw, String status, String paymentOrderNo) {}

    @Transactional(readOnly = true)
    public List<MyOrder> mine(long buyerId) {
        return orders.findTop50ByBuyerIdOrderByIdDesc(buyerId).stream().map(o -> new MyOrder(o.getId(), o.getCreatedAt().toString(),
                users.findById(o.getSellerId()).map(User::getDisplayName).orElse("판매자"), o.getItemsDesc(), o.getAmount(), o.getStatus(),
                o.getPaymentOrderNo())).toList();
    }

    private Long resolveAttribution(long buyerId, Long recipeId, RevenuePolicy p) {
        if (recipeId == null) return null;
        Recipe r = recipes.findById(recipeId).filter(x -> "PUBLISHED".equals(x.getStatus())).orElse(null);
        if (r == null) return null;
        Instant since = Instant.now().minus(Duration.ofDays(p.attributionWindowDays()));
        boolean engaged = List.of("QUALIFIED_VIEW", "COOK_START", "COOK_COMPLETE", "SAVE").stream()
                .anyMatch(t -> engagements.countByUserIdAndRecipeIdAndEventTypeAndOccurredAtAfter(buyerId, recipeId, t, since) > 0);
        return engaged ? r.getCreatorId() : null;
    }
}
