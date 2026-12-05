package com.sotdam.api.kitchen;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity
@Table(name = "meal_entries")
@Getter
@Setter
public class MealEntry {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private LocalDate mealDate;
    private String slot;
    private int servings;
    private Long recipeId;
    private Instant createdAt = Instant.now();

    public interface Repo extends JpaRepository<MealEntry, Long> {
        List<MealEntry> findByUserIdAndMealDateBetweenOrderByMealDateAscIdAsc(Long userId, LocalDate from, LocalDate to);
        void deleteByRecipeId(Long recipeId);
    }
}
