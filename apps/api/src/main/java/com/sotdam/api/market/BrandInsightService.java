package com.sotdam.api.market;

import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.b2b.CampaignReportService;
import com.sotdam.api.billing.Purchase;
import com.sotdam.api.common.Months;
import com.sotdam.api.promo.PromotionService;
import com.sotdam.api.sponsor.SponsorService;
import com.sotdam.api.tester.TesterService;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Year;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A8 브랜드 분석: 그해 채널별 집행액(광고·판촉 쿠폰·협찬·체험단 무상 제공 가치·B2B 결제)과 광고 퍼널, 브랜드 등급.
 * 등급: 연간 집행액 1천만 원 이상 ROYAL, 3백만 원 이상 GOLD, 그 밖 STANDARD.
 */
@Service
public class BrandInsightService {
    static final List<String> B2B_KINDS = List.of("JOB_POST", "HIRING_PLAN", "TEAM_SEATS", "API_PLAN", "PARTNER_PRO", "DATA_API");

    public interface BrandPurchases extends JpaRepository<Purchase, Long> {
        List<Purchase> findByUserIdAndKindInAndRefundedFalse(Long userId, Collection<String> kinds);
    }

    public record Channel(String channel, long krw) {}
    public record Funnel(long impressions, long clicks, long saves, long cooks, long purchases, long salesKrw) {}
    public record Insight(long brandId, String name, String tier, long yearSpendKrw, List<Channel> byChannel, Funnel funnel) {}

    private final AdRepos.Campaigns campaigns;
    private final CampaignReportService reports;
    private final PromotionService promotions;
    private final SponsorService sponsors;
    private final TesterService testers;
    private final BrandPurchases purchases;
    private final UserRepository users;
    private final CreatorProfileRepository profiles;

    public BrandInsightService(AdRepos.Campaigns campaigns, CampaignReportService reports, PromotionService promotions, SponsorService sponsors,
                               TesterService testers, BrandPurchases purchases, UserRepository users, CreatorProfileRepository profiles) {
        this.campaigns = campaigns;
        this.reports = reports;
        this.promotions = promotions;
        this.sponsors = sponsors;
        this.testers = testers;
        this.purchases = purchases;
        this.users = users;
        this.profiles = profiles;
    }

    public static String tierOf(long yearSpendKrw) {
        return yearSpendKrw >= V4.ROYAL_KRW ? "ROYAL" : yearSpendKrw >= V4.GOLD_KRW ? "GOLD" : "STANDARD";
    }

    @Transactional(readOnly = true)
    public Insight insight(long brandId, Integer yearOrNull) {
        int year = yearOrNull == null ? Year.now(Months.KST).getValue() : yearOrNull;
        String y = String.valueOf(year);
        long ads = 0, imp = 0, clicks = 0, saves = 0, cooks = 0, orders = 0, sales = 0;
        for (Campaign c : campaigns.findByAdvertiserIdOrderByIdDesc(brandId)) {
            if (c.getStartDate().getYear() != year) continue;
            ads += c.getSpent();
            var t = reports.report(c.getId(), brandId).totals();
            imp += t.impressions(); clicks += t.clicks(); saves += t.saves(); cooks += t.cooks(); orders += t.orders(); sales += t.orderRevenueKrw();
        }
        long promo = promotions.spend(brandId, Months.startOf(java.time.YearMonth.of(year, 1)), Months.startOf(java.time.YearMonth.of(year + 1, 1)));
        long sponsor = sponsors.spend(brandId, y);
        long tester = testers.spend(brandId, year);
        long b2b = purchases.findByUserIdAndKindInAndRefundedFalse(brandId, B2B_KINDS).stream().filter(p -> p.getYm() != null && p.getYm().startsWith(y))
                .mapToLong(Purchase::getGross).sum();
        List<Channel> ch = List.of(new Channel("ADS", ads), new Channel("PROMOTION", promo), new Channel("SPONSORSHIP", sponsor),
                new Channel("TESTER", tester), new Channel("B2B", b2b));
        long total = ch.stream().mapToLong(Channel::krw).sum();
        String name = users.findById(brandId).map(User::getDisplayName).orElse("브랜드");
        return new Insight(brandId, name, tierOf(total), total, ch, new Funnel(imp, clicks, saves, cooks, orders, sales));
    }

    @Transactional(readOnly = true)
    public List<Insight> all(Integer year) {
        return users.findAll().stream()
                .filter(u -> u.roleList().contains("BUSINESS") || profiles.findById(u.getId()).map(CreatorProfile::isBusiness).orElse(false))
                .map(u -> insight(u.getId(), year))
                .sorted(Comparator.comparingLong(Insight::yearSpendKrw).reversed()).toList();
    }
}
