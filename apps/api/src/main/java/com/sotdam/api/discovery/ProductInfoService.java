package com.sotdam.api.discovery;

import com.sotdam.api.commerce.CommerceController;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.user.UserRepository;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.Comparator;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 판매자 상품 정보(내용량·재료 연결·영양·알레르기·원재료)와 재료별 마켓 100g당 가격 비교. */
@Service
public class ProductInfoService {
    public interface ProductLookup extends JpaRepository<Product, Long> {
        List<Product> findByActiveTrueAndIngredientSlug(String ingredientSlug);
    }

    @Converter
    public static class NutritionConverter implements AttributeConverter<DiscoveryDtos.ProductNutrition, String> {
        public String convertToDatabaseColumn(DiscoveryDtos.ProductNutrition v) { return v == null ? null : Json.write(v); }
        public DiscoveryDtos.ProductNutrition convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? null : Json.read(s, DiscoveryDtos.ProductNutrition.class);
        }
    }

    public record InfoBody(Integer netGrams, String ingredientSlug, DiscoveryDtos.ProductNutrition nutrition, List<String> allergens,
                           String ingredientsText) {}

    public record PriceCompare(DiscoveryDtos.IngredientInfo ingredient, List<CommerceController.ProductView> products) {}

    private final ProductLookup products;
    private final IngredientService ingredients;
    private final CommerceController commerce;
    private final UserRepository users;

    public ProductInfoService(ProductLookup products, IngredientService ingredients, CommerceController commerce, UserRepository users) {
        this.products = products;
        this.ingredients = ingredients;
        this.commerce = commerce;
        this.users = users;
    }

    /** 판매자 본인 상품만. 보낸 칸만 바꾸고, 빈 문자열은 지우기. */
    @Transactional
    public CommerceController.ProductView updateInfo(long sellerId, long productId, InfoBody b) {
        Product p = products.findById(productId).filter(x -> x.getSellerId() == sellerId).orElseThrow(() -> ApiException.notFound("상품"));
        apply(p, b);
        return commerce.view(products.save(p));
    }

    /** 시드·관리용(소유자 확인 없음) */
    public void apply(Product p, InfoBody b) {
        if (b == null) throw ApiException.invalid("바꿀 내용을 보내 주세요");
        if (b.netGrams() != null) {
            if (b.netGrams() < 1 || b.netGrams() > 1_000_000) throw ApiException.invalid("내용량은 1g~1,000kg 사이로 적어 주세요");
            p.setNetGrams(b.netGrams());
        }
        if (b.ingredientSlug() != null) {
            if (b.ingredientSlug().isBlank()) p.setIngredientSlug(null);
            else p.setIngredientSlug(ingredients.find(b.ingredientSlug()).orElseThrow(() -> ApiException.invalid("재료 사전에 없는 재료예요: " + b.ingredientSlug())).slug());
        }
        if (b.nutrition() != null) {
            var n = b.nutrition();
            if (n.kcal() < 0 || n.carbs() < 0 || n.protein() < 0 || n.fat() < 0 || n.sodiumMg() < 0) throw ApiException.invalid("영양 수치는 0 이상이에요");
            p.setNutrition(new DiscoveryDtos.ProductNutrition(n.kcal(), n.carbs(), n.protein(), n.fat(), n.sodiumMg(),
                    n.per() == null || n.per().isBlank() ? "100g" : n.per().trim()));
        }
        if (b.allergens() != null) {
            for (String a : b.allergens()) if (!IngredientService.ALLERGENS.contains(a)) throw ApiException.invalid("알 수 없는 알레르기 코드예요: " + a);
            List<String> ordered = IngredientService.ALLERGENS.stream().filter(b.allergens()::contains).toList();
            p.setAllergens(ordered.isEmpty() ? "" : "|" + String.join("|", ordered) + "|");
        }
        if (b.ingredientsText() != null) {
            String t = b.ingredientsText().trim();
            if (t.length() > 2000) throw ApiException.invalid("원재료명은 2,000자까지 적을 수 있어요");
            p.setIngredientsText(t.isEmpty() ? null : t);
        }
    }

    /** 같은 재료에 연결된 마켓 상품을 100g당 가격이 싼 순으로(내용량 모르는 상품은 뒤로) */
    @Transactional(readOnly = true)
    public PriceCompare compare(String slugOrName, Long viewerId) {
        DiscoveryDtos.IngredientInfo info = ingredients.get(slugOrName);
        boolean adult = viewerId != null && users.findById(viewerId).map(u -> u.isAdultVerified()).orElse(false);
        List<CommerceController.ProductView> list = products.findByActiveTrueAndIngredientSlug(info.slug()).stream()
                .filter(p -> adult || !p.isAdultOnly())
                .sorted(Comparator.comparing(Product::unitPricePer100gKrw, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Product::getPriceKrw))
                .map(commerce::view).toList();
        return new PriceCompare(info, list);
    }
}
