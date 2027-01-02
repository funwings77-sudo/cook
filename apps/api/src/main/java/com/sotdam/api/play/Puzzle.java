package com.sotdam.api.play;

import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "puzzles")
@Getter
@Setter
public class Puzzle {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String code;
    private String answer;
    private String country;
    /** 흔한 재료 → 결정적 재료 순서 6개 */
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "clues_json")
    private List<String> clues = new ArrayList<>();
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "options_json")
    private List<String> options = new ArrayList<>();
    private String story;
    private int difficulty;
    /** 공개 레시피 원본 id(WB-…) 또는 레시피 주소(slug) */
    private String recipeRef;
    private String status; // DRAFT(후보) | APPROVED(확인함) | HIDDEN
    private String reviewer;
    private Instant reviewedAt;
    private Instant createdAt = Instant.now();
}
