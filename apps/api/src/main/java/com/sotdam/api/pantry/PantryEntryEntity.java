package com.sotdam.api.pantry;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

/** 내 냉장고 한 칸의 자세한 정보(두는 곳·양·기한). 무엇이 있는지는 users.pantry(이름 목록)가 기준이다. */
@Entity
@Table(name = "pantry_entries")
@Getter
@Setter
public class PantryEntryEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private String name;
    private String slug;
    private String zone;
    private Double qty;
    private String unit;
    private LocalDate bestBefore;
    private int sortOrder;
    private Instant updatedAt = Instant.now();

    public interface Repo extends JpaRepository<PantryEntryEntity, Long> {
        List<PantryEntryEntity> findByUserIdOrderBySortOrderAscIdAsc(Long userId);

        @Modifying
        @Query("delete from PantryEntryEntity e where e.userId = :userId")
        void deleteByUser(Long userId);
    }
}
