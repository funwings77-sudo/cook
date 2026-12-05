package com.sotdam.api.partner;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** 데이터 API 키. 키 원문은 저장하지 않고 SHA-256 해시만 둔다(만들 때 한 번만 보여 줌). */
@Entity(name = "PartnerApiKey")
@Table(name = "api_keys")
@Getter
@Setter
public class ApiKey {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long ownerId;
    private String name;
    private String prefix;
    private String keyHash;
    private Instant createdAt = Instant.now();
    private Instant lastUsedAt;
    private Instant revokedAt;

    public interface Repo extends JpaRepository<ApiKey, Long> {
        Optional<ApiKey> findByKeyHash(String keyHash);
        List<ApiKey> findByOwnerIdAndRevokedAtIsNullOrderByIdDesc(Long ownerId);
        long countByOwnerIdAndRevokedAtIsNull(Long ownerId);
    }

    /** 키·날짜별 호출 수 */
    @Entity(name = "PartnerApiUsage")
    @Table(name = "api_usage_daily")
    @Getter
    @Setter
    public static class Usage {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long keyId;
        private Long ownerId;
        private LocalDate usageDate;
        private String ym;
        private long calls;
    }

    public interface Usages extends JpaRepository<Usage, Long> {
        Optional<Usage> findByKeyIdAndUsageDate(Long keyId, LocalDate usageDate);
        @Query("select coalesce(sum(u.calls), 0) from PartnerApiUsage u where u.ownerId = :ownerId and u.ym = :ym")
        long callsFor(Long ownerId, String ym);
        @Query("select u.usageDate, sum(u.calls) from PartnerApiUsage u where u.ownerId = :ownerId and u.ym = :ym group by u.usageDate order by u.usageDate")
        List<Object[]> byDay(Long ownerId, String ym);
        @Query("select coalesce(sum(u.calls), 0) from PartnerApiUsage u where u.ym = :ym")
        long totalFor(String ym);
    }

    /** 달·크리에이터별로 API가 내보낸 레시피 수 — DATA_API 배분 근거 */
    @Entity(name = "PartnerRecipeServe")
    @Table(name = "api_recipe_serves")
    @Getter
    @Setter
    public static class RecipeServe {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private String ym;
        private Long creatorId;
        private long recipes;
    }

    public interface RecipeServes extends JpaRepository<RecipeServe, Long> {
        Optional<RecipeServe> findByYmAndCreatorId(String ym, Long creatorId);
        List<RecipeServe> findByYm(String ym);
    }
}
