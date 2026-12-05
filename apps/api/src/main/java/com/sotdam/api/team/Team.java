package com.sotdam.api.team;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** 사업자 팀 이용권(직원 교육). 사업자 1곳당 팀 1개, 좌석 수와 만료일만 가진다. */
@Entity
@Table(name = "teams")
@Getter
@Setter
public class Team {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long ownerId;
    private int seats;
    private Instant expiresAt;
    private Instant createdAt = Instant.now();

    public boolean active(Instant now) { return expiresAt != null && expiresAt.isAfter(now); }

    public interface Repo extends JpaRepository<Team, Long> {
        Optional<Team> findByOwnerId(Long ownerId);
        @Query("select count(t) from Team t where t.expiresAt > :now")
        long countActive(Instant now);
    }

    @Entity(name = "TeamMember")
    @Table(name = "team_members")
    @Getter
    @Setter
    public static class Member {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long teamId;
        private String email;
        private Long userId;
        private String status; // INVITED | ACTIVE
        private Instant invitedAt = Instant.now();
        private Instant joinedAt;
    }

    public interface Members extends JpaRepository<Member, Long> {
        List<Member> findByTeamIdOrderByIdAsc(Long teamId);
        long countByTeamId(Long teamId);
        Optional<Member> findByTeamIdAndEmailIgnoreCase(Long teamId, String email);
        List<Member> findByUserIdAndStatus(Long userId, String status);
        List<Member> findByEmailIgnoreCaseAndStatus(String email, String status);
        List<Member> findByUserId(Long userId);
    }

    /** 팀원의 클래스 시청 분 — TEAM_POOL 배분 근거 */
    @Entity(name = "TeamWatch")
    @Table(name = "team_watches")
    @Getter
    @Setter
    public static class Watch {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long teamId;
        private Long userId;
        private Long classId;
        private Long creatorId;
        private int minutes;
        private String ym;
        private Instant occurredAt = Instant.now();
    }

    public interface Watches extends JpaRepository<Watch, Long> {
        @Query("select w.creatorId, sum(w.minutes) from TeamWatch w where w.teamId = :teamId and w.ym = :ym group by w.creatorId")
        List<Object[]> minutesByCreator(Long teamId, String ym);
        @Query("select coalesce(sum(w.minutes), 0) from TeamWatch w where w.userId = :userId and w.classId = :classId and w.ym = :ym")
        long minutesFor(Long userId, Long classId, String ym);
        @Query("select max(w.occurredAt) from TeamWatch w where w.userId = :userId")
        Instant lastAt(Long userId);
    }
}
