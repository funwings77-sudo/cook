package com.sotdam.api.sponsor;

import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

/** A3 브랜드 협찬 공고(사업자). 크리에이터 1명당 협찬비(부가세 포함) × 수락 인원을 웹 결제한다. */
@Entity
@Table(name = "sponsor_briefs")
@Getter
@Setter
public class SponsorBrief {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long brandId;
    private String title;
    private String description;
    private Long productId;
    private String category;
    private long feeKrw;
    private int slots;
    private int acceptedCount;
    private LocalDate applyBy;
    private LocalDate deliverBy;
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "requirements_json")
    private List<String> requirements = new ArrayList<>();
    private String status = "OPEN"; // OPEN | CLOSED
    private Instant createdAt = Instant.now();

    public interface Repo extends JpaRepository<SponsorBrief, Long> {
        List<SponsorBrief> findByBrandIdOrderByIdDesc(Long brandId);
        List<SponsorBrief> findByStatusOrderByIdDesc(String status);
        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select b from SponsorBrief b where b.id = :id")
        Optional<SponsorBrief> lockById(Long id);
    }

    /** 크리에이터 지원 → (수락 ACCEPTED_UNPAID → 결제 ACCEPTED) → 레시피 제출 DELIVERED → 검수 통과 COMPLETED(정산) */
    @Entity(name = "SponsorApplication")
    @Table(name = "sponsor_applications")
    @Getter
    @Setter
    public static class Application {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long briefId;
        private Long creatorId;
        private String pitch;
        private String sampleRecipeIds = "";
        private String status = "APPLIED";
        private String paymentOrderNo;
        private Long purchaseId;
        private Long deliveredRecipeId;
        private Instant deliveredAt;
        private Instant completedAt;
        private Instant createdAt = Instant.now();

        public List<Long> samples() {
            return sampleRecipeIds == null ? List.of() : Arrays.stream(sampleRecipeIds.split(",")).filter(s -> !s.isBlank()).map(Long::parseLong).toList();
        }
    }

    public interface AppRepo extends JpaRepository<Application, Long> {
        List<Application> findByBriefIdOrderByIdAsc(Long briefId);
        List<Application> findByCreatorIdOrderByIdDesc(Long creatorId);
        List<Application> findAllByOrderByIdDesc();
        Optional<Application> findByBriefIdAndCreatorId(Long briefId, Long creatorId);
        List<Application> findByDeliveredRecipeIdAndStatus(Long recipeId, String status);
        List<Application> findByStatus(String status);
        long countByBriefIdAndStatus(Long briefId, String status);
    }
}
