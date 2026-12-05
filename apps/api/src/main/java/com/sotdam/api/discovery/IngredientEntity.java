package com.sotdam.api.discovery;

import com.sotdam.api.common.Json;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

/** 재료 사전 한 항목. 본문은 계약 모양(IngredientInfo) 그대로 JSON 한 칸에 두고, 검색용 열만 따로 뺀다. */
@Entity
@Table(name = "ingredients")
@Getter
@Setter
public class IngredientEntity {
    @Id
    private String slug;
    private String name;
    private String groupCode;
    /** 모든 언어 별칭(소문자, 공백 제거)을 |로 이은 것 */
    private String aliasText = "";
    @Convert(converter = InfoConverter.class)
    @Column(name = "data_json")
    private DiscoveryDtos.IngredientInfo data;
    private Instant updatedAt = Instant.now();

    public interface Repo extends JpaRepository<IngredientEntity, String> {
        List<IngredientEntity> findAllByOrderByNameAsc();
    }

    @Converter
    public static class InfoConverter implements AttributeConverter<DiscoveryDtos.IngredientInfo, String> {
        public String convertToDatabaseColumn(DiscoveryDtos.IngredientInfo v) { return v == null ? "{}" : Json.write(v); }
        public DiscoveryDtos.IngredientInfo convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? null : Json.read(s, DiscoveryDtos.IngredientInfo.class);
        }
    }
}
