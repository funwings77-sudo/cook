package com.sotdam.api.kitchen;

import com.sotdam.api.common.Json;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import tools.jackson.core.type.TypeReference;

@Entity
@Table(name = "shopping_items")
@Getter
@Setter
public class ShoppingItem {
    public record RecipeRef(long id, String title) {}

    @Converter
    public static class RefsConv implements AttributeConverter<List<RecipeRef>, String> {
        public String convertToDatabaseColumn(List<RecipeRef> v) { return Json.write(v == null ? List.of() : v); }
        public List<RecipeRef> convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? new ArrayList<>() : new ArrayList<>(Json.read(s, new TypeReference<List<RecipeRef>>() {}));
        }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String name;
    private String nameKey;
    private String amount;
    private Double grams;
    private String aisle;
    private boolean checked;
    @Convert(converter = RefsConv.class)
    @Column(name = "recipes_json")
    private List<RecipeRef> recipes = new ArrayList<>();
    private Long estPriceKrw;
    private Long productId;
    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PrePersist
    @PreUpdate
    void touch() { updatedAt = Instant.now(); }

    public interface Repo extends JpaRepository<ShoppingItem, Long> {
        List<ShoppingItem> findByUserIdOrderByIdAsc(Long userId);
    }
}
