package com.sotdam.api.kitchen;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** 레시피 박스(폴더) · 박스 안 레시피 · 레시피별 개인 메모 엔티티 */
public final class Collections {
    private Collections() {}

    @Entity(name = "CollectionBox")
    @Table(name = "recipe_collections")
    @Getter
    @Setter
    public static class Box {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long userId;
        private String name;
        private String emoji;
        private Instant createdAt = Instant.now();
        private Instant updatedAt = Instant.now();
    }

    @Entity(name = "CollectionEntry")
    @Table(name = "collection_recipes")
    @Getter
    @Setter
    public static class Entry {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long collectionId;
        private Long recipeId;
        private Instant createdAt = Instant.now();
    }

    @Entity(name = "RecipeNote")
    @Table(name = "recipe_notes")
    @Getter
    @Setter
    public static class Note {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long userId;
        private Long recipeId;
        private String noteText;
        private Instant updatedAt = Instant.now();
    }

    public interface Boxes extends JpaRepository<Box, Long> {
        List<Box> findByUserIdOrderByUpdatedAtDesc(Long userId);
        long countByUserId(Long userId);
    }

    public interface Entries extends JpaRepository<Entry, Long> {
        List<Entry> findByCollectionIdOrderByCreatedAtDesc(Long collectionId);
        long countByCollectionId(Long collectionId);
        Optional<Entry> findByCollectionIdAndRecipeId(Long collectionId, Long recipeId);
        void deleteByCollectionId(Long collectionId);
        void deleteByRecipeId(Long recipeId);

        @Query("select e.collectionId from CollectionEntry e, CollectionBox b where b.id = e.collectionId and b.userId = :userId and e.recipeId = :recipeId")
        List<Long> containing(Long userId, Long recipeId);
    }

    public interface Notes extends JpaRepository<Note, Long> {
        Optional<Note> findByUserIdAndRecipeId(Long userId, Long recipeId);
        void deleteByRecipeId(Long recipeId);
    }
}
