package com.sotdam.api.publicdata;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

/** v6 공개 레시피 가져오기 표: 새 재료 후보 · 실행 기록 */
public final class PublicImportEntities {
    private PublicImportEntities() {}

    /** 재료 사전에 없는 재료 이름(자동으로 사전에 넣지 않는다 — 마스터가 보고 고른다) */
    @Entity(name = "IngredientCandidate")
    @Table(name = "new_ingredient_candidates")
    @Getter
    @Setter
    public static class Candidate {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private String name;
        private int recipeCount;
        private String sampleRecipeIds = "";   // 레시피 id 최대 5개, 쉼표 구분
        private Instant updatedAt = Instant.now();
    }

    public interface Candidates extends JpaRepository<Candidate, Long> {
        List<Candidate> findTop100ByOrderByRecipeCountDescNameAsc();
    }

    @Entity(name = "PublicImportRun")
    @Table(name = "public_import_runs")
    @Getter
    @Setter
    public static class Run {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Instant startedAt;
        private Instant finishedAt;
        private String fileHash;
        private int createdCount;
        private int updatedCount;
        private int unchangedCount;
        private int removedCount;
        private int failedCount;
        private long durationMs;
        @Column(name = "summary_json")
        private String summaryJson;   // 파일 머리(sources·summary·dropped·skipped)
        @Column(name = "failures_json")
        private String failuresJson;  // [{id, reason}]
    }

    public interface Runs extends JpaRepository<Run, Long> {
        Optional<Run> findFirstByOrderByIdDesc();
    }
}
