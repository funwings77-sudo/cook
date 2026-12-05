package com.sotdam.api.brew;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/** v4 B4: 시음·발효 음식 기록(비공개). 마신 것·만든 곳은 사용자가 적는 글(브랜드 DB 없음). */
@Entity
@Table(name = "tasting_notes")
@Getter
@Setter
public class TastingNote {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String name;
    private String kind;
    private String maker;
    private Double abv;
    private int rating;
    private int scoreSweet;
    private int scoreSour;
    private int scoreBody;
    private int scoreFizz;
    private int scoreAroma;
    private String notes;
    private String photoUploadId;
    private Long batchId;
    private LocalDate tastedAt;
    private Instant createdAt = Instant.now();

    public interface Repo extends JpaRepository<TastingNote, Long> {
        Page<TastingNote> findByUserIdOrderByTastedAtDescIdDesc(Long userId, Pageable p);
        Page<TastingNote> findByUserIdAndKindOrderByTastedAtDescIdDesc(Long userId, String kind, Pageable p);
        Page<TastingNote> findByUserIdAndKindNotInOrderByTastedAtDescIdDesc(Long userId, java.util.Collection<String> kinds, Pageable p);
        List<TastingNote> findByUserId(Long userId);
    }
}
