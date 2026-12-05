package com.sotdam.api.discovery;

import com.sotdam.api.common.Json;
import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import tools.jackson.core.type.TypeReference;

/** 가이드(기법·손질·발효 기초·민속주 아카이브·안전). 본문 문장은 모두 이 프로젝트를 위해 새로 쓴 것. */
@Entity
@Table(name = "guides")
@Getter
@Setter
public class GuideEntity {
    @Id
    private String slug;
    @Column(name = "guide_type")
    private String type;
    private String title;
    private String summary;
    private String coverUrl;
    private String region;
    private int minutes = 5;
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "tags_json")
    private List<String> tags = new ArrayList<>();
    @Convert(converter = Sections.class)
    @Column(name = "sections_json")
    private List<DiscoveryDtos.GuideSection> sections = new ArrayList<>();
    @Convert(converter = Ids.class)
    @Column(name = "related_recipe_ids_json")
    private List<Long> relatedRecipeIds = new ArrayList<>();
    @Convert(converter = JsonConverters.StringList.class)
    @Column(name = "sources_json")
    private List<String> sources = new ArrayList<>();
    private String status = "PUBLISHED";
    private Instant updatedAt = Instant.now();

    public interface Repo extends JpaRepository<GuideEntity, String> {
        List<GuideEntity> findAllByOrderByTypeAscTitleAsc();
    }

    @Converter
    public static class Sections implements AttributeConverter<List<DiscoveryDtos.GuideSection>, String> {
        public String convertToDatabaseColumn(List<DiscoveryDtos.GuideSection> v) { return Json.write(v == null ? List.of() : v); }
        public List<DiscoveryDtos.GuideSection> convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? new ArrayList<>() : Json.read(s, new TypeReference<List<DiscoveryDtos.GuideSection>>() {});
        }
    }

    @Converter
    public static class Ids implements AttributeConverter<List<Long>, String> {
        public String convertToDatabaseColumn(List<Long> v) { return Json.write(v == null ? List.of() : v); }
        public List<Long> convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? new ArrayList<>() : Json.read(s, new TypeReference<List<Long>>() {});
        }
    }
}
