package com.sotdam.api.b2b;

import com.sotdam.api.ads.AdImpression;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.commerce.ShopOrder;
import com.sotdam.api.recipe.Engagement;
import com.sotdam.api.revenue.PolicyService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 브랜드 성과 리포트(리테일 미디어): 노출 → 클릭 → 저장·요리(랜딩 레시피) → 구매(랜딩 상품).
 * 기여 규칙: 광고를 클릭한 같은 사용자가 클릭 뒤 N일(정책 attributionWindowDays, 기본 7일) 안에 한 행동만 성과로 센다.
 *  - saves·cooks: 랜딩 레시피의 SAVE·COOK_COMPLETE 참여
 *  - orders·orderRevenueKrw: 랜딩 상품이 들어 있는 결제 완료 주문(주문의 해당 상품 줄 금액만)
 *  비로그인 노출·클릭은 사용자를 알 수 없어 구매로 이어 붙이지 않는다.
 * 비율: CTR = 클릭/노출, cookRate = 요리/클릭, purchaseRate = 주문/클릭, ROAS = 주문 매출/집행액(집행 0이면 null).
 */
@Service
public class CampaignReportService {
    public record Totals(long impressions, long clicks, long saves, long cooks, long orders, long orderRevenueKrw, long spentKrw) {}
    public record Rates(double ctr, double cookRate, double purchaseRate, Double roas) {}
    public record Day(String date, long impressions, long clicks, long cooks, long orders, long orderRevenueKrw) {}
    public record Report(long campaignId, String name, Totals totals, Rates rates, List<Day> daily, int attributionWindowDays) {}

    private final EntityManager em;
    private final PolicyService policy;

    public CampaignReportService(EntityManager em, PolicyService policy) {
        this.em = em;
        this.policy = policy;
    }

    private static final class Acc { long impressions, clicks, cooks, orders, revenue; }

    @Transactional(readOnly = true)
    public Report report(long campaignId, long uid) {
        Campaign c = em.find(Campaign.class, campaignId);
        if (c == null || c.getAdvertiserId() != uid) throw ApiException.notFound("캠페인");
        int windowDays = policy.current().attributionWindowDays();
        Duration window = Duration.ofDays(windowDays);
        Map<LocalDate, Acc> days = new TreeMap<>();

        List<AdImpression> imps = em.createQuery("select i from AdImpression i where i.campaignId = :c", AdImpression.class)
                .setParameter("c", campaignId).getResultList();
        // 사용자별 클릭 시각(기여 기준)
        Map<Long, List<Instant>> clicksByUser = new TreeMap<>();
        long clicks = 0;
        for (AdImpression i : imps) {
            days.computeIfAbsent(i.getServedDate(), d -> new Acc()).impressions++;
            if (!i.isClicked()) continue;
            clicks++;
            Instant at = i.getClickedAt() != null ? i.getClickedAt() : i.getServedAt();
            days.computeIfAbsent(at.atZone(Months.KST).toLocalDate(), d -> new Acc()).clicks++;
            Long user = i.getClickUserId() != null ? i.getClickUserId() : i.getUserId();
            if (user != null) clicksByUser.computeIfAbsent(user, u -> new java.util.ArrayList<>()).add(at);
        }

        long saves = 0, cooks = 0, orders = 0, revenue = 0;
        if (!clicksByUser.isEmpty() && c.getLandingRecipeId() != null) {
            List<Engagement> evs = em.createQuery("select e from Engagement e where e.recipeId = :r and e.userId in :u and e.eventType in ('SAVE', 'COOK_COMPLETE')", Engagement.class)
                    .setParameter("r", c.getLandingRecipeId()).setParameter("u", clicksByUser.keySet()).getResultList();
            for (Engagement e : evs) {
                if (!attributed(clicksByUser.get(e.getUserId()), e.getOccurredAt(), window)) continue;
                if ("SAVE".equals(e.getEventType())) saves++;
                else { cooks++; days.computeIfAbsent(e.getOccurredAt().atZone(Months.KST).toLocalDate(), d -> new Acc()).cooks++; }
            }
        }
        if (!clicksByUser.isEmpty() && c.getLandingProductId() != null) {
            String token = "|" + c.getLandingProductId() + ":";
            List<ShopOrder> os = em.createQuery("select o from ShopOrder o where o.buyerId in :u and o.status = 'PAID' and o.productLines like :t", ShopOrder.class)
                    .setParameter("u", clicksByUser.keySet()).setParameter("t", "%" + token + "%").getResultList();
            for (ShopOrder o : os) {
                if (!attributed(clicksByUser.get(o.getBuyerId()), o.getCreatedAt(), window)) continue;
                long line = lineAmount(o.getProductLines(), c.getLandingProductId());
                orders++;
                revenue += line;
                Acc a = days.computeIfAbsent(o.getCreatedAt().atZone(Months.KST).toLocalDate(), d -> new Acc());
                a.orders++;
                a.revenue += line;
            }
        }

        long impressions = imps.size();
        Totals totals = new Totals(impressions, clicks, saves, cooks, orders, revenue, c.getSpent());
        Rates rates = new Rates(ratio(clicks, impressions), ratio(cooks, clicks), ratio(orders, clicks),
                c.getSpent() == 0 ? null : BigDecimal.valueOf(revenue).divide(BigDecimal.valueOf(c.getSpent()), 4, RoundingMode.HALF_UP).doubleValue());
        List<Day> daily = days.entrySet().stream().map(e -> new Day(e.getKey().toString(), e.getValue().impressions, e.getValue().clicks,
                e.getValue().cooks, e.getValue().orders, e.getValue().revenue)).toList();
        return new Report(c.getId(), c.getName(), totals, rates, daily, windowDays);
    }

    /** 행동 시각 at이 어떤 클릭 뒤 window 안인가 */
    static boolean attributed(List<Instant> clickTimes, Instant at, Duration window) {
        if (clickTimes == null || at == null) return false;
        for (Instant t : clickTimes) if (!at.isBefore(t) && !at.isAfter(t.plus(window))) return true;
        return false;
    }

    /** product_lines "|{productId}:{qty}:{amount}|..." 에서 그 상품 줄 금액 */
    static long lineAmount(String lines, long productId) {
        if (lines == null) return 0;
        long sum = 0;
        Set<String> seen = new HashSet<>();
        for (String part : lines.split("\\|")) {
            String[] f = part.split(":");
            if (f.length == 3 && f[0].equals(String.valueOf(productId)) && seen.add(part)) sum += Long.parseLong(f[2]);
        }
        return sum;
    }

    static double ratio(long a, long b) {
        if (b == 0) return 0;
        return BigDecimal.valueOf(a).divide(BigDecimal.valueOf(b), 4, RoundingMode.HALF_UP).doubleValue();
    }
}
