package com.sotdam.api.kitchen;

import com.sotdam.api.discovery.DiscoveryDtos;
import com.sotdam.api.discovery.IngredientService;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;

/**
 * 장보기·AI가 재료 사전(B1 IngredientService)을 쓰는 창구. 사전에 없으면 FoodFacts의 작은 규칙표로 대신한다.
 */
@Component
public class IngredientBridge {
    private final IngredientService dictionary;

    public IngredientBridge(IngredientService dictionary) { this.dictionary = dictionary; }

    private Optional<DiscoveryDtos.IngredientInfo> info(String name) {
        try { return dictionary.match(name); } catch (RuntimeException e) { return Optional.empty(); }
    }

    public String aisle(String name) {
        if (name != null && name.contains("냉동")) return "FROZEN";
        if (FoodFacts.skipInShopping(name)) return "ETC";
        return info(name).map(i -> switch (i.group() == null ? "OTHER" : i.group()) {
            case "GRAIN" -> "GRAIN_BAKERY";
            case "VEGETABLE", "FRUIT" -> "PRODUCE";
            case "MEAT", "SEAFOOD" -> "MEAT_SEAFOOD";
            case "DAIRY_EGG" -> "DAIRY_EGG";
            case "SEASONING", "OIL", "FERMENT_STARTER", "HERB_SPICE" -> "SEASONING";
            case "LIQUOR_BASE" -> "DRINK_LIQUOR";
            default -> FoodFacts.aisle(name);
        }).orElseGet(() -> FoodFacts.aisle(name));
    }

    /** 예상 가격(원, 추정). 그램을 모르면 가정 계량("2큰술")을 사전의 단위 무게로 그램으로 바꿔 계산 */
    public Long estPrice(String name, Double grams, String household) {
        var i = info(name).orElse(null);
        if (i != null && i.pricePer100gKrw() != null && i.pricePer100gKrw() > 0) {
            Double g = grams != null ? grams : IngredientService.toGrams(household, i.gramsPerUnit());
            if (g != null && g > 0) return Math.max(10, Math.round(i.pricePer100gKrw() * g / 100.0 / 10.0) * 10);
            return null;
        }
        return FoodFacts.estPrice(name, grams);
    }

    public record Sub(String name, String slug, String ratio, String note) {}

    public List<Sub> substitutes(String name) {
        return info(name).map(i -> i.substitutes() == null ? List.<Sub>of()
                : i.substitutes().stream().map(s -> new Sub(s.name(), s.slug(), s.ratio(), s.note())).toList()).orElse(List.of());
    }
}
