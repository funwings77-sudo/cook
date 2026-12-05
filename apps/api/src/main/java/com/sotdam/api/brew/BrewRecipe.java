package com.sotdam.api.brew;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.sotdam.api.common.Json;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import tools.jackson.core.type.TypeReference;

/** v4 B5: 배치를 공개 레시피로 공유한 것(양조 레시피 라이브러리). alcoholic이면 성인 인증 사용자에게만 보인다. */
@Entity
@Table(name = "brew_recipes")
@Getter
@Setter
public class BrewRecipe {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Ingredient(String name, Double grams, String amount) {}
    public record TimelineStep(double afterDays, String text) {}

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long authorId;
    private String name;
    private String kind;
    private String style;
    private String summary;
    @Column(name = "volume_l")
    private Double volumeL;
    private Double og;
    private Double fg;
    private Double abv;
    private String ingredientsJson = "[]";
    private String timelineJson = "[]";
    private boolean alcoholic;
    private int likes;
    private int clones;
    private Long fromBatchId;
    private boolean hidden;
    private Instant createdAt = Instant.now();

    public List<Ingredient> ingredients() { return new ArrayList<>(Json.read(ingredientsJson, new TypeReference<List<Ingredient>>() {})); }
    public void ingredients(List<Ingredient> l) { ingredientsJson = Json.write(l); }
    public List<TimelineStep> timeline() { return new ArrayList<>(Json.read(timelineJson, new TypeReference<List<TimelineStep>>() {})); }
    public void timeline(List<TimelineStep> l) { timelineJson = Json.write(l); }

    public interface Repo extends JpaRepository<BrewRecipe, Long> {
        List<BrewRecipe> findByHiddenFalse();
        List<BrewRecipe> findByAuthorIdOrderByCreatedAtDesc(Long authorId);
    }

    @Entity
    @Table(name = "brew_recipe_likes")
    @Getter
    @Setter
    public static class Like {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long brewRecipeId;
        private Long userId;
        private Instant createdAt = Instant.now();

        public interface Repo extends JpaRepository<Like, Long> {
            Optional<Like> findByBrewRecipeIdAndUserId(Long brewRecipeId, Long userId);
            boolean existsByBrewRecipeIdAndUserId(Long brewRecipeId, Long userId);
            void deleteByBrewRecipeId(Long brewRecipeId);
            long countByBrewRecipeId(Long brewRecipeId);
        }
    }
}
