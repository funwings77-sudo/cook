package com.sotdam.api.recipe;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

/** 레시피 단계의 다른 언어 글(요리 모드 두 언어 보기·읽어 주기). 한국어 본문 해시가 같을 때만 다시 쓴다. */
@Entity
@Table(name = "recipe_texts")
@Getter
@Setter
public class RecipeText {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private long recipeId;
    private String lang;
    private String contentHash;
    private String bodyJson;
    private Instant createdAt = Instant.now();

    public interface Repo extends JpaRepository<RecipeText, Long> {
        Optional<RecipeText> findByRecipeIdAndLang(long recipeId, String lang);
    }
}
