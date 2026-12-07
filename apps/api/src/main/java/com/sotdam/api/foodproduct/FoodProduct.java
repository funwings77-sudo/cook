package com.sotdam.api.foodproduct;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** 가공식품(시판 제품) 한 건 — Open Food Facts(ODbL) 한국 판매 제품. 영양은 100g(ml)당. */
@Entity
@Table(name = "food_products")
@Getter
@Setter
public class FoodProduct {
    @Id
    private String barcode;
    private String name;
    private String nameEn;
    private String brand;
    private String quantity;
    private Double netGrams;
    /** en:카테고리 태그를 |로 이은 것 */
    private String categories = "";
    private String ingredientsText;
    /** 식약처 알레르기 코드(|EGG|MILK| 형식) */
    private String allergens = "";
    private String traces = "";
    /** 원문 알레르기·혼입 태그(영어, |로 이음) */
    private String allergenTags = "";
    @Column(name = "per100g_json")
    private String per100gJson;
    private String nutriscore;
    private Integer nova;
    private String ingredientSlug;
    private String linkedBy;
    private String sourceModified;
    private String sourceHash;
    private Instant updatedAt = Instant.now();

    public interface Repo extends JpaRepository<FoodProduct, String> {
        List<FoodProduct> findByIngredientSlugOrderByNameAsc(String ingredientSlug, Pageable page);

        long countByIngredientSlug(String ingredientSlug);

        @Query("select p from FoodProduct p where lower(p.name) like :q or lower(coalesce(p.nameEn, '')) like :q "
                + "or lower(coalesce(p.brand, '')) like :q or p.barcode = :code order by p.name")
        List<FoodProduct> search(@Param("q") String likeLower, @Param("code") String code, Pageable page);

        @Query("select p.barcode, p.sourceHash from FoodProduct p")
        List<Object[]> hashes();
    }
}
