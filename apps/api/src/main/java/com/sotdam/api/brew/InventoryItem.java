package com.sotdam.api.brew;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

/** v4 B2: 양조·제빵·발효 재료 재고(본인만). lowNotified = 부족 알림을 이미 보냈는가(다시 채우면 풀림). */
@Entity
@Table(name = "inventory_items")
@Getter
@Setter
public class InventoryItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String name;
    private String ingredientSlug;
    private String category;
    private double qty;
    private String unit;
    private Double lowAt;
    private LocalDate bestBefore;
    private String lot;
    private String note;
    private boolean lowNotified;
    private LocalDate expiryNotifiedOn;
    private Instant updatedAt = Instant.now();

    public boolean low() { return lowAt != null && qty < lowAt; }

    public boolean expiringSoon(LocalDate today) { return bestBefore != null && !bestBefore.isAfter(today.plusDays(7)); }

    public interface Repo extends JpaRepository<InventoryItem, Long> {
        List<InventoryItem> findByUserIdOrderByNameAsc(Long userId);
        List<InventoryItem> findByBestBeforeLessThanEqual(LocalDate date);
    }
}
