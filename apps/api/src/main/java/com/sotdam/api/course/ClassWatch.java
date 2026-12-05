package com.sotdam.api.course;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** 마스터 패스 클래스 시청 분 — 클래스 풀 배분 근거(사용자 중심). */
@Entity
@Table(name = "class_watches")
@Getter
@Setter
public class ClassWatch {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private Long classId;
    private Long creatorId;
    private int minutes;
    private String ym;
    private Instant occurredAt = Instant.now();

    public interface Repo extends JpaRepository<ClassWatch, Long> {
        @Query("select w.userId, w.creatorId, sum(w.minutes) from ClassWatch w where w.ym = :ym group by w.userId, w.creatorId")
        List<Object[]> minutesByUserCreator(String ym);
        @Query("select coalesce(sum(w.minutes), 0) from ClassWatch w where w.userId = :userId and w.classId = :classId and w.ym = :ym")
        long minutesFor(Long userId, Long classId, String ym);
    }
}
