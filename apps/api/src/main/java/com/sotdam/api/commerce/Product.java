package com.sotdam.api.commerce;

import jakarta.persistence.*;
import java.util.Arrays;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "products")
@Getter
@Setter
public class Product {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long sellerId;
    private String title;
    private String imageUrl;
    private long priceKrw;
    private String category;
    private boolean adultOnly;
    private int stock;
    /** 이 상품을 '재료 담기'로 연결한 레시피 id 목록(|1|2|) */
    private String recipeIds = "";
    private boolean active = true;
    // v3(B1) 판매자 상품 정보 도구 — 100g당 가격 비교·영양·알레르기·원재료
    private Integer netGrams;
    private String ingredientSlug;
    @Convert(converter = com.sotdam.api.discovery.ProductInfoService.NutritionConverter.class)
    @Column(name = "nutrition_json")
    private com.sotdam.api.discovery.DiscoveryDtos.ProductNutrition nutrition;
    private String allergens = "";   // |WHEAT|SOY|
    private String ingredientsText;
    // v4(S1): 바코드 · 입점 심사(PENDING_REVIEW는 active=false로 숨겨 두고 승인 때 공개) · 리뷰 집계 · 주방용품 도구
    private String barcode;
    private String reviewStatus = "APPROVED";
    private String reviewNote;
    private String tools = "";       // |무쇠팬|
    private long ratingSum;
    private int reviewCount;

    public List<String> toolList() { return tools == null ? List.of() : Arrays.stream(tools.split("[|]")).filter(s -> !s.isBlank()).toList(); }
    public Double rating() { return reviewCount == 0 ? null : Math.round(ratingSum * 10.0 / reviewCount) / 10.0; }

    /** 100g당 가격(원, 반올림). 내용량을 모르면 null */
    public Long unitPricePer100gKrw() { return netGrams == null || netGrams <= 0 ? null : Math.round(priceKrw * 100.0 / netGrams); }

    public List<String> allergenList() {
        return allergens == null ? List.of() : Arrays.stream(allergens.split("\\|")).filter(s -> !s.isBlank()).toList();
    }

    public List<Long> recipeIdList() {
        return Arrays.stream(recipeIds.split("\\|")).filter(s -> !s.isBlank()).map(Long::parseLong).toList();
    }
}
