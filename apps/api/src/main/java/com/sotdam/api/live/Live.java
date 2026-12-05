package com.sotdam.api.live;

import jakarta.persistence.*;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** A1 라이브 강좌. 저장 상태는 SCHEDULED·CANCELED뿐이고 LIVE·ENDED는 시각으로 계산한다. */
@Entity
@Table(name = "lives")
@Getter
@Setter
public class Live {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long creatorId;
    private String title;
    private String summary;
    private String coverUrl;
    private Long classId;
    private Instant startsAt;
    private int minutes;
    private long priceKrw;
    private boolean includedInMaster;
    private Integer capacity;
    private String level;
    /** 외부 방송 주소(https) — 권한 있는 사람에게 시작 10분 전부터만 준다. 목록·상세에는 내리지 않는다 */
    private String streamUrl;
    private String status = "SCHEDULED";
    private Long replayLessonId;
    private String replayUrl;
    private Instant startingNotifiedAt;
    private Instant createdAt = Instant.now();

    public Instant endsAt() { return startsAt.plus(Duration.ofMinutes(minutes)); }
    public Instant opensAt() { return startsAt.minus(Duration.ofMinutes(10)); }

    public String statusAt(Instant now) {
        if ("CANCELED".equals(status)) return "CANCELED";
        if (now.isBefore(startsAt)) return "SCHEDULED";
        return now.isBefore(endsAt()) ? "LIVE" : "ENDED";
    }

    public boolean replayAvailable() { return replayLessonId != null || replayUrl != null; }

    public interface Repo extends JpaRepository<Live, Long> {
        List<Live> findByCreatorIdOrderByStartsAtDesc(Long creatorId);
        List<Live> findAllByOrderByStartsAtDesc();
        @Query("select l from Live l where l.status = 'SCHEDULED' and l.startingNotifiedAt is null and l.startsAt > :from and l.startsAt <= :to")
        List<Live> startingBetween(Instant from, Instant to);
    }

    @Entity(name = "LiveRsvp")
    @Table(name = "live_rsvps")
    @Getter
    @Setter
    public static class Rsvp {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long liveId;
        private Long userId;
        private Instant rsvpAt = Instant.now();
        private boolean paid;
        private Long purchaseId;
        private Instant attendedAt;
    }

    public interface RsvpRepo extends JpaRepository<Rsvp, Long> {
        Optional<Rsvp> findByLiveIdAndUserId(Long liveId, Long userId);
        List<Rsvp> findByLiveIdOrderByRsvpAtAsc(Long liveId);
        List<Rsvp> findByUserIdOrderByRsvpAtDesc(Long userId);
        long countByLiveId(Long liveId);
    }
}
