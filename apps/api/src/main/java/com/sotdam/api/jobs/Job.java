package com.sotdam.api.jobs;

import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/**
 * 채용 공고(사업자). DRAFT → (공고 1건 결제 또는 채용 이용권) OPEN → CLOSED(직접 마감) / EXPIRED(기간 끝).
 * hidden: 신고 처리(B2 신고 시스템, targetType JOB)로 숨긴 공고 — 목록·상세에서 빠진다.
 */
@Entity(name = "Job")
@Table(name = "jobs")
@Getter
@Setter
public class Job {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long studioId;
    private String title;
    private String role;
    private String employment;
    private String region;
    private String salaryText;
    private String description;
    @Column(name = "requirements_json")
    @Convert(converter = JsonConverters.StringList.class)
    private List<String> requirements = new ArrayList<>();
    @Column(name = "benefits_json")
    @Convert(converter = JsonConverters.StringList.class)
    private List<String> benefits = new ArrayList<>();
    private String status = "DRAFT";
    private boolean featured;
    private boolean hidden;
    private Instant createdAt = Instant.now();
    private Instant openedAt;
    private Instant closesAt;

    public interface Repo extends JpaRepository<Job, Long> {
        List<Job> findByStudioIdOrderByIdDesc(Long studioId);
        List<Job> findAllByOrderByIdDesc();
        List<Job> findByStatusAndHiddenFalse(String status);
        List<Job> findByStudioIdAndStatus(Long studioId, String status);
        long countByStatus(String status);
        long countByStudioIdAndStatus(Long studioId, String status);
        @Query("select j from Job j where j.status = 'OPEN' and j.closesAt is not null and j.closesAt < :now")
        List<Job> dueToExpire(Instant now);
    }

    @Entity(name = "JobApplication")
    @Table(name = "job_applications")
    @Getter
    @Setter
    public static class Application {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long jobId;
        private Long userId;
        private String message;
        private String portfolioUrl;
        /** 붙인 수료 확인서 코드 "SD-AAAA-BBBB,SD-..." */
        private String certificateCodes = "";
        private String status = "SUBMITTED";
        private Instant createdAt = Instant.now();
    }

    public interface Applications extends JpaRepository<Application, Long> {
        List<Application> findByJobIdOrderByIdDesc(Long jobId);
        List<Application> findByUserIdOrderByIdDesc(Long userId);
        Optional<Application> findByJobIdAndUserId(Long jobId, Long userId);
        long countByJobId(Long jobId);
    }
}
