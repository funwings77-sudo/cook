package com.sotdam.api.tester;

import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** A4 체험단 캠페인(사업자) · 지원 · 상품 리뷰 */
@Entity
@Table(name = "tester_campaigns")
@Getter
@Setter
public class TesterCampaign {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long brandId;
    private Long productId;
    private String title;
    private String description;
    private int slots;
    private LocalDate applyBy;
    private LocalDate reviewBy;
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "questions_json")
    private List<String> questions = new ArrayList<>();
    /** RECRUITING | SELECTED | REVIEWING | ENDED (리뷰 기한이 지나면 계산으로도 ENDED) */
    private String status = "RECRUITING";
    private boolean shippingPurged;
    private Instant createdAt = Instant.now();

    public String statusOn(LocalDate today) { return today.isAfter(reviewBy) ? "ENDED" : status; }

    public interface Repo extends JpaRepository<TesterCampaign, Long> {
        List<TesterCampaign> findByBrandIdOrderByIdDesc(Long brandId);
        List<TesterCampaign> findAllByOrderByIdDesc();
        @Query("select c from TesterCampaign c where c.shippingPurged = false and c.reviewBy < :before")
        List<TesterCampaign> purgeDue(LocalDate before);
    }

    /** 지원. 배송지(ship*)는 선정된 뒤 지원자가 넣고, 그 브랜드만 보며, 캠페인 종료 30일 뒤 지운다(로그에 남기지 않음) */
    @Entity(name = "TesterApplication")
    @Table(name = "tester_applications")
    @Getter
    @Setter
    public static class Application {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long campaignId;
        private Long userId;
        @Convert(converter = JsonConverters.StringList.class)
        @Column(name = "answers_json")
        private List<String> answers = new ArrayList<>();
        private String status = "APPLIED"; // APPLIED | SELECTED | NOT_SELECTED | REVIEWED
        private String shipName;
        private String shipPhone;
        private String shipAddress;
        private Instant createdAt = Instant.now();

        @Override public String toString() { return "TesterApplication#" + id; } // 배송지가 로그에 찍히지 않게
    }

    public interface AppRepo extends JpaRepository<Application, Long> {
        List<Application> findByCampaignIdOrderByIdAsc(Long campaignId);
        List<Application> findByUserIdOrderByIdDesc(Long userId);
        Optional<Application> findByCampaignIdAndUserId(Long campaignId, Long userId);
        long countByCampaignId(Long campaignId);
        long countByCampaignIdAndStatusIn(Long campaignId, List<String> statuses);
    }

    @Entity(name = "ProductReview")
    @Table(name = "product_reviews")
    @Getter
    @Setter
    public static class Review {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long productId;
        private Long userId;
        private int rating;
        private String text;
        private String photoUrl;
        private boolean tester;
        private Instant createdAt = Instant.now();
    }

    public interface ReviewRepo extends JpaRepository<Review, Long> {
        org.springframework.data.domain.Page<Review> findByProductIdOrderByCreatedAtDesc(Long productId, org.springframework.data.domain.Pageable p);
        Optional<Review> findByProductIdAndUserId(Long productId, Long userId);
    }
}
