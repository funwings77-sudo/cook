package com.sotdam.api.brew;

import jakarta.persistence.*;
import java.util.Arrays;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

/** v4 B1: 페어링용 음료(직접 쓴 목록 — 상표·제품명 없이 일반 이름만). flavors = 이 음료와 잘 맞는 음식 맛. */
@Entity
@Table(name = "drinks")
@Getter
@Setter
public class Drink {
    @Id
    private String slug;
    private String name;
    private boolean alcoholic;
    private String abvRange;
    private String description;
    private String flavors = "";
    private String guideSlug;
    private int sortOrder;

    public List<String> flavorList() { return flavors == null ? List.of() : Arrays.stream(flavors.split("[|]")).filter(x -> !x.isBlank()).toList(); }

    public interface Repo extends JpaRepository<Drink, String> {
        List<Drink> findAllByOrderBySortOrderAsc();
    }
}
