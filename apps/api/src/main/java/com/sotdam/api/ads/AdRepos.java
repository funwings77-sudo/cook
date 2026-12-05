package com.sotdam.api.ads;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public final class AdRepos {
    private AdRepos() {}

    public interface Campaigns extends JpaRepository<Campaign, Long> {
        List<Campaign> findByStatusAndPlacement(String status, String placement);
        List<Campaign> findByAdvertiserIdOrderByIdDesc(Long advertiserId);
        List<Campaign> findAllByOrderByIdDesc();
        List<Campaign> findByStatusAndBillingModelAndLandingRecipeId(String status, String billingModel, Long landingRecipeId);
        long countByStatus(String status);
        List<Campaign> findByBillingModel(String billingModel);
    }

    public interface Impressions extends JpaRepository<AdImpression, String> {
        long countByDeviceKeyAndServedDateAndCampaignId(String deviceKey, LocalDate date, Long campaignId);
        @Query("select coalesce(sum(i.cost), 0) from AdImpression i where i.campaignId = :campaignId and i.servedDate = :date")
        long spentOn(Long campaignId, LocalDate date);
        List<AdImpression> findByUserIdAndConvertedFalseAndServedAtAfterAndCampaignIdIn(Long userId, Instant after, List<Long> campaignIds);
        @Query("select i.campaignId, coalesce(sum(i.cost), 0) from AdImpression i where i.ym = :ym group by i.campaignId")
        List<Object[]> spendByCampaign(String ym);
        @Query("select i.contextCreatorId, coalesce(sum(i.cost), 0) from AdImpression i where i.ym = :ym and i.contextCreatorId is not null group by i.contextCreatorId")
        List<Object[]> spendByContextCreator(String ym);
    }
}
