package com.sotdam.api.recipe;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface RecipeRepository extends JpaRepository<Recipe, Long>, JpaSpecificationExecutor<Recipe> {
    Optional<Recipe> findBySlug(String slug);
    List<Recipe> findByCreatorIdOrderByUpdatedAtDesc(Long creatorId);
    List<Recipe> findByStatusOrderByUpdatedAtAsc(String status);
    long countByStatus(String status);
    long countByCreatorIdAndStatus(Long creatorId, String status);
    List<Recipe> findByStatus(String status);
}
