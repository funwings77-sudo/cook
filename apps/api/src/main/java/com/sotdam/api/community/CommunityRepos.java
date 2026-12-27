package com.sotdam.api.community;

import com.sotdam.api.common.JsonConverters;
import com.sotdam.api.cook.CookLog;
import com.sotdam.api.recipe.Recipe;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** 커뮤니티 엔티티·저장소(조리 인증 좋아요 · Q&A · 신고 · 팔로우 · 숏폼 좋아요) */
public final class CommunityRepos {
    private CommunityRepos() {}

    // ───────── 엔티티 ─────────
    @Entity(name = "CookLike")
    @Table(name = "cook_likes")
    @Getter
    @Setter
    public static class CookLike {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long cookId;
        private Long userId;
        private Instant createdAt = Instant.now();
    }

    @Entity(name = "CommunityThread")
    @Table(name = "community_threads")
    @Getter
    @Setter
    public static class Thread {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private String board;
        private String title;
        private String body;
        private Long authorId;
        private Long recipeId;
        @Convert(converter = JsonConverters.StringList.class)
        @Column(name = "photo_ids_json")
        private List<String> photoIds = new ArrayList<>();
        private boolean expertRequested;
        private String status = "OPEN"; // OPEN | ANSWERED | CLOSED
        private Long acceptedAnswerId;
        private int answerCount;
        private boolean hidden;
        private Instant createdAt = Instant.now();
        private Instant updatedAt = Instant.now();
    }

    @Entity(name = "CommunityAnswer")
    @Table(name = "community_answers")
    @Getter
    @Setter
    public static class Answer {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long threadId;
        private Long authorId;
        private String body;
        private boolean accepted;
        private int helpful;
        private boolean hidden;
        private Instant createdAt = Instant.now();
    }

    @Entity(name = "AnswerHelpful")
    @Table(name = "answer_helpful")
    @Getter
    @Setter
    public static class Helpful {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long answerId;
        private Long userId;
        private Instant createdAt = Instant.now();
    }

    @Entity(name = "ContentReport")
    @Table(name = "reports")
    @Getter
    @Setter
    public static class Report {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long reporterId;
        private String targetType;
        private Long targetId;
        private String reason;
        private String preview;
        private String status = "OPEN"; // OPEN | DISMISSED | ACTIONED
        private String note;
        private Long resolvedBy;
        private Instant resolvedAt;
        private Instant createdAt = Instant.now();
    }

    @Entity(name = "CreatorFollow")
    @Table(name = "follows")
    @Getter
    @Setter
    public static class Follow {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long followerId;
        private Long creatorId;
        private Instant createdAt = Instant.now();
    }

    @Entity(name = "ShortLike")
    @Table(name = "short_likes")
    @Getter
    @Setter
    public static class ShortLike {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private String shortId;
        private Long userId;
        private Instant createdAt = Instant.now();
    }

    // ───────── 저장소 ─────────
    public interface PublicCooks extends JpaRepository<CookLog, Long> {
        Page<CookLog> findByRecipeIdAndPublicReviewTrueAndHiddenFalseOrderByCookedAtDesc(Long recipeId, Pageable p);
        long countByRecipeIdAndPublicReviewTrueAndHiddenFalse(Long recipeId);
        Optional<CookLog> findFirstByRecipeIdAndUserIdAndPublicReviewTrueAndHiddenFalseOrderByCookedAtDesc(Long recipeId, Long userId);
        List<CookLog> findTop500ByPublicReviewTrueAndHiddenFalseAndVideoFileIdIsNotNullOrderByCookedAtDesc();

        @Query(value = "select c from CookLog c where c.publicReview = true and c.hidden = false and c.recipeId in (select r.id from Recipe r where r.creatorId = :creatorId) order by c.cookedAt desc",
                countQuery = "select count(c) from CookLog c where c.publicReview = true and c.hidden = false and c.recipeId in (select r.id from Recipe r where r.creatorId = :creatorId)")
        Page<CookLog> forCreator(Long creatorId, Pageable p);
    }

    public interface CookLikes extends JpaRepository<CookLike, Long> {
        void deleteByCookId(Long cookId);
        boolean existsByCookIdAndUserId(Long cookId, Long userId);
        Optional<CookLike> findByCookIdAndUserId(Long cookId, Long userId);
    }

    public interface Threads extends JpaRepository<Thread, Long> {
        @Query(value = "select t from CommunityThread t where t.hidden = false and (:board is null or t.board = :board) and (:expert = false or t.expertRequested = true)"
                + " and (:author is null or t.authorId = :author) and (:q is null or lower(t.title) like :q or t.body like :q) order by t.createdAt desc",
                countQuery = "select count(t) from CommunityThread t where t.hidden = false and (:board is null or t.board = :board) and (:expert = false or t.expertRequested = true)"
                        + " and (:author is null or t.authorId = :author) and (:q is null or lower(t.title) like :q or t.body like :q)")
        Page<Thread> search(String board, boolean expert, Long author, String q, Pageable p);

        long countByAuthorIdAndExpertRequestedTrueAndCreatedAtAfter(Long authorId, Instant after);
        List<Thread> findTop100ByExpertRequestedTrueAndStatusAndHiddenFalseOrderByCreatedAtAsc(String status);
    }

    public interface Answers extends JpaRepository<Answer, Long> {
        List<Answer> findByThreadIdOrderByCreatedAtAsc(Long threadId);
        long countByAuthorIdAndHiddenFalse(Long authorId);
    }

    public interface Helpfuls extends JpaRepository<Helpful, Long> {
        boolean existsByAnswerIdAndUserId(Long answerId, Long userId);
    }

    public interface Reports extends JpaRepository<Report, Long> {
        List<Report> findTop200ByStatusOrderByCreatedAtDesc(String status);
        List<Report> findTop200ByOrderByCreatedAtDesc();
        List<Report> findByTargetTypeAndTargetIdAndStatus(String targetType, Long targetId, String status);
        boolean existsByReporterIdAndTargetTypeAndTargetIdAndStatus(Long reporterId, String targetType, Long targetId, String status);
    }

    public interface Follows extends JpaRepository<Follow, Long> {
        boolean existsByFollowerIdAndCreatorId(Long followerId, Long creatorId);
        Optional<Follow> findByFollowerIdAndCreatorId(Long followerId, Long creatorId);
        long countByCreatorId(Long creatorId);
        List<Follow> findByFollowerIdOrderByCreatedAtDesc(Long followerId);
        List<Follow> findTop1000ByCreatorId(Long creatorId);
    }

    public interface ShortLikes extends JpaRepository<ShortLike, Long> {
        boolean existsByShortIdAndUserId(String shortId, Long userId);
        Optional<ShortLike> findByShortIdAndUserId(String shortId, Long userId);
        long countByShortId(String shortId);
    }

    /** 커뮤니티가 레시피를 보는 쿼리(전문가 판정·피드). 모두 PUBLISHED만 */
    public interface CommunityRecipes extends JpaRepository<Recipe, Long> {
        boolean existsByCreatorIdAndStatusAndVerifiedTrueAndCategory(Long creatorId, String status, String category);
        boolean existsByCreatorIdAndStatusAndVerifiedTrue(Long creatorId, String status);
        List<Recipe> findByCreatorIdAndStatusOrderByPublishedAtDesc(Long creatorId, String status);

        @Query("select distinct r.creatorId from Recipe r where r.status = 'PUBLISHED' and r.verified = true and (:category is null or r.category = :category)")
        List<Long> expertIds(String category);

        @Query("select distinct r.category from Recipe r where r.creatorId = :creatorId and r.status = 'PUBLISHED' and r.verified = true")
        List<String> expertCategories(Long creatorId);

        @Query(value = "select r from Recipe r where r.status = 'PUBLISHED' and (:adult = true or r.adultOnly = false)"
                + " and r.creatorId in (select f.creatorId from CreatorFollow f where f.followerId = :uid) order by r.publishedAt desc, r.id desc",
                countQuery = "select count(r) from Recipe r where r.status = 'PUBLISHED' and (:adult = true or r.adultOnly = false)"
                        + " and r.creatorId in (select f.creatorId from CreatorFollow f where f.followerId = :uid)")
        Page<Recipe> feed(Long uid, boolean adult, Pageable p);
    }
}
