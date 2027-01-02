package com.sotdam.api.play;

import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "puzzle_plays")
@Getter
@Setter
public class PuzzlePlay {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private LocalDate playDate;
    private Long puzzleId;
    private Long userId;
    private String guestKey;
    private int hints;
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "wrong_json")
    private List<String> wrong = new ArrayList<>();
    private String state = "PLAYING"; // PLAYING | WON | LOST
    private int score;
    private boolean openedRecipe;
    /** 그날이 지난 뒤에 풀었다(연속 기록 · 기준 수치에서 뺀다) */
    private boolean late;
    /** A = 지금대로 · B = 쉬운 버전 */
    private String variant = "A";
    private Instant startedAt = Instant.now();
    private Instant finishedAt;
}
