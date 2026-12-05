package com.sotdam.api.cook;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "cook_logs")
@Getter
@Setter
public class CookLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private Long recipeId;
    private Integer rating;
    private String note;
    private String photoFileId;
    private Instant cookedAt = Instant.now();
    // v3 공개 조리 인증(후기)
    private boolean publicReview;
    private String publicComment;
    private String videoFileId;
    private boolean hidden;
    private int likeCount;
    private String replyText;
    private Instant replyAt;
}
