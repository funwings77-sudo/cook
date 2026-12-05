package com.sotdam.api.recipe;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity
@Table(name = "saved_recipes")
@Getter
@Setter
public class SavedRecipe {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private Long recipeId;
    private Instant createdAt = Instant.now();

    public interface Repo extends JpaRepository<SavedRecipe, Long> {
        boolean existsByUserIdAndRecipeId(Long userId, Long recipeId);
        void deleteByUserIdAndRecipeId(Long userId, Long recipeId);
        List<SavedRecipe> findByUserIdOrderByCreatedAtDesc(Long userId);
    }
}
