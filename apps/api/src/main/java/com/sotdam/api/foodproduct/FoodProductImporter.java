package com.sotdam.api.foodproduct;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.sotdam.api.common.Json;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * tools/import/fetch_openfoodfacts.py 가 만든 resources/import/food-products.json → food_products 표.
 * 멱등: 바코드마다 내용 해시가 바뀐 것만 고치고, 파일에서 빠진 바코드는 지운다(사용자 데이터가 붙지 않는 참고 표라서).
 */
@Component
@ConditionalOnProperty(name = "sotdam.import.food-products", havingValue = "true")
public class FoodProductImporter {
    private static final Logger log = LoggerFactory.getLogger(FoodProductImporter.class);
    static final int BATCH = 500;

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record FileDoc(Integer format, Map<String, Object> source, List<Item> products) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Item(String barcode, String name, String nameEn, String brand, String quantity, Double netGrams, List<String> categories,
                       String ingredientsText, List<String> allergens, List<String> traces, List<String> allergenTags,
                       Map<String, Double> per100g, String nutriscore, Integer nova, String ingredientSlug, String linkedBy, String lastModified) {}

    private final FoodProduct.Repo repo;
    private final TransactionTemplate tx;
    private final ResourceLoader resources;
    private final String file;

    FoodProductImporter(FoodProduct.Repo repo, TransactionTemplate tx, ResourceLoader resources,
                        @Value("${sotdam.import.food-products-file:classpath:import/food-products.json}") String file) {
        this.repo = repo;
        this.tx = tx;
        this.resources = resources;
        this.file = file;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Order(60)
    public void onReady() {
        try {
            run(resources.getResource(file));
        } catch (RuntimeException e) {
            log.warn("가공식품 정보 가져오기 건너뜀: {}", e.getMessage());
        }
    }

    public int[] run(Resource res) {
        if (!res.exists()) return new int[] {0, 0, 0};
        FileDoc doc;
        try (InputStream in = res.getInputStream()) {
            doc = Json.read(new String(in.readAllBytes(), StandardCharsets.UTF_8), FileDoc.class);
        } catch (IOException e) {
            throw new IllegalStateException("가공식품 파일을 읽지 못했어요: " + res, e);
        }
        long t0 = System.currentTimeMillis();
        Map<String, String> have = new HashMap<>();
        for (Object[] row : repo.hashes()) have.put((String) row[0], (String) row[1]);
        List<Item> items = doc.products() == null ? List.of() : doc.products().stream()
                .filter(i -> i.barcode() != null && i.barcode().matches("\\d{8,20}") && i.name() != null && !i.name().isBlank()).toList();
        Set<String> inFile = new HashSet<>();
        int[] counts = {0, 0, 0}; // 새로 · 고침 · 지움
        for (int from = 0; from < items.size(); from += BATCH) {
            List<Item> part = items.subList(from, Math.min(items.size(), from + BATCH));
            tx.executeWithoutResult(s -> {
                for (Item it : part) {
                    inFile.add(it.barcode());
                    String h = hash(it);
                    String old = have.get(it.barcode());
                    if (h.equals(old)) continue;
                    FoodProduct p = old == null ? new FoodProduct() : repo.findById(it.barcode()).orElseGet(FoodProduct::new);
                    apply(p, it, h);
                    repo.save(p);
                    counts[old == null ? 0 : 1]++;
                }
            });
        }
        List<String> gone = have.keySet().stream().filter(b -> !inFile.contains(b)).toList();
        if (!gone.isEmpty()) tx.executeWithoutResult(s -> repo.deleteAllById(gone));
        counts[2] = gone.size();
        if (counts[0] + counts[1] + counts[2] > 0)
            log.info("가공식품 정보(Open Food Facts): 새로 {} · 고침 {} · 지움 {} ({}ms)", counts[0], counts[1], counts[2], System.currentTimeMillis() - t0);
        return counts;
    }

    static void apply(FoodProduct p, Item it, String hash) {
        p.setBarcode(it.barcode());
        p.setName(cut(it.name().trim(), 200));
        p.setNameEn(cut(blank(it.nameEn()), 200));
        p.setBrand(cut(blank(it.brand()), 120));
        p.setQuantity(cut(blank(it.quantity()), 60));
        p.setNetGrams(it.netGrams() != null && it.netGrams() > 0 ? it.netGrams() : null);
        p.setCategories(cut(join(it.categories()), 1000));
        p.setIngredientsText(blank(it.ingredientsText()));
        p.setAllergens(cut(join(it.allergens()), 300));
        p.setTraces(cut(join(it.traces()), 300));
        p.setAllergenTags(cut(join(it.allergenTags()), 500));
        p.setPer100gJson(it.per100g() == null || it.per100g().isEmpty() ? null : Json.write(it.per100g()));
        p.setNutriscore(it.nutriscore() != null && it.nutriscore().matches("[a-e]") ? it.nutriscore() : null);
        p.setNova(it.nova() != null && it.nova() >= 1 && it.nova() <= 4 ? it.nova() : null);
        p.setIngredientSlug(blank(it.ingredientSlug()));
        p.setLinkedBy(blank(it.linkedBy()));
        p.setSourceModified(blank(it.lastModified()));
        p.setSourceHash(hash);
        p.setUpdatedAt(Instant.now());
    }

    static String join(List<String> xs) {
        if (xs == null || xs.isEmpty()) return "";
        List<String> clean = xs.stream().filter(x -> x != null && !x.isBlank() && !x.contains("|")).map(String::trim).distinct().toList();
        return clean.isEmpty() ? "" : "|" + String.join("|", clean) + "|";
    }

    static String hash(Item it) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(Json.write(it).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d).substring(0, 32);
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    private static String cut(String s, int n) { return s == null ? null : s.length() <= n ? s : s.substring(0, n); }
}
