package com.sotdam.api.learning;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** 클래스 학습 엔티티: 강의 진도 · 과제 제출 · 수료 확인서 */
public final class Learning {
    private Learning() {}

    @Entity(name = "LessonProgress")
    @Table(name = "lesson_progress")
    @Getter
    @Setter
    public static class Progress {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long userId;
        private Long classId;
        private Long lessonId;
        private Instant completedAt = Instant.now();
    }

    public interface ProgressRepo extends JpaRepository<Progress, Long> {
        List<Progress> findByUserIdAndClassId(Long userId, Long classId);
        Optional<Progress> findByUserIdAndLessonId(Long userId, Long lessonId);
        long countByUserId(Long userId);
        @Query("select max(p.completedAt) from LessonProgress p where p.userId = :userId")
        Instant lastAt(Long userId);
    }

    @Entity(name = "AssignmentSubmission")
    @Table(name = "assignment_submissions")
    @Getter
    @Setter
    public static class Submission {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long classId;
        private Long lessonId;
        private Long userId;
        private Long creatorId;
        private String photoFileId;
        private String note;
        private String status; // PENDING | PASSED | RETRY
        private Integer score;
        private String feedback;
        private Instant createdAt = Instant.now();
        private Instant gradedAt;
    }

    public interface SubmissionRepo extends JpaRepository<Submission, Long> {
        List<Submission> findByUserIdAndClassIdOrderByIdDesc(Long userId, Long classId);
        List<Submission> findByCreatorIdOrderByIdDesc(Long creatorId);
        List<Submission> findByCreatorIdAndStatusOrderByIdAsc(Long creatorId, String status);
        Optional<Submission> findFirstByUserIdAndLessonIdOrderByIdDesc(Long userId, Long lessonId);
    }

    @Entity(name = "ClassCertificate")
    @Table(name = "certificates")
    @Getter
    @Setter
    public static class Certificate {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private String code;
        private Long userId;
        private Long classId;
        private Instant issuedAt = Instant.now();
        private int lessons;
        private int minutes;
    }

    public interface CertificateRepo extends JpaRepository<Certificate, Long> {
        Optional<Certificate> findByCode(String code);
        Optional<Certificate> findByUserIdAndClassId(Long userId, Long classId);
        List<Certificate> findByUserIdOrderByIdDesc(Long userId);
        long countByUserId(Long userId);
        boolean existsByCode(String code);
    }
}
