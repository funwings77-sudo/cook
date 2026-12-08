package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.foodproduct.FoodProduct;
import com.sotdam.api.foodproduct.FoodProductImporter;
import com.sotdam.api.publicdata.PublicRecipeImporter;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * 가공식품 정보(Open Food Facts, ODbL) 표 가져오기·조회와, 공개 레시피의 출처 공식 영양(officialNutrition)을 확인한다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v7food;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.storage.dir=target/test-uploads-v7food",
        "sotdam.import.food-products=true",
        "sotdam.import.food-products-file=classpath:import/test-food-products.json"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class V7FoodProductAndOfficialNutritionTest {
    @LocalServerPort int port;
    @Autowired FoodProductImporter foodImporter;
    @Autowired FoodProduct.Repo foods;
    @Autowired PublicRecipeImporter recipeImporter;
    @Autowired RecipeRepository recipes;
    final HttpClient http = HttpClient.newHttpClient();

    JsonNode get(String path) throws Exception {
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return Json.MAPPER.readTree(r.body());
    }

    int status(String path) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).GET().build(),
                HttpResponse.BodyHandlers.ofString()).statusCode();
    }

    @Test @Order(1)
    void 시작할_때_넣고_다시_돌려도_그대로() {
        assertThat(foods.count()).isEqualTo(3);
        int[] again = foodImporter.run(new ClassPathResource("import/test-food-products.json"));
        assertThat(again).containsExactly(0, 0, 0);
    }

    @Test @Order(2)
    void 재료에_연결된_제품과_출처를_로그인_없이_본다() throws Exception {
        JsonNode p = get("/ingredients/soy-sauce/packaged");
        assertThat(p.get("total").asLong()).isEqualTo(1);
        JsonNode item = p.get("items").get(0);
        assertThat(item.get("name").asText()).isEqualTo("시험 진간장");
        assertThat(item.get("allergens").toString()).contains("SOY", "WHEAT");
        assertThat(item.get("per100g").get("sodiumMg").asDouble()).isEqualTo(5800.0);
        assertThat(item.get("sourceUrl").asText()).isEqualTo("https://world.openfoodfacts.org/product/8801007000011");
        assertThat(p.get("license").asText()).contains("ODbL");
        assertThat(p.get("attribution").asText()).contains("Open Food Facts");
        assertThat(get("/ingredients/rice/packaged").get("total").asLong()).isZero();
    }

    @Test @Order(3)
    void 이름_브랜드_바코드로_찾는다() throws Exception {
        assertThat(get("/food-products?q=" + java.net.URLEncoder.encode("우유", StandardCharsets.UTF_8)).get("items").get(0).get("barcode").asText())
                .isEqualTo("8801115114031");
        assertThat(get("/food-products?q=" + java.net.URLEncoder.encode("시험식품", StandardCharsets.UTF_8)).get("items").size()).isEqualTo(1);
        assertThat(get("/food-products?q=8801007000011").get("items").get(0).get("name").asText()).isEqualTo("시험 진간장");
        JsonNode supplement = get("/food-products/0860006940416");
        assertThat(supplement.get("per100g") == null || supplement.get("per100g").isNull()).isTrue(); // 빈 값은 응답에서 빠진다
        assertThat(status("/food-products/1111111111111")).isEqualTo(404);
    }

    @Test @Order(4)
    void 파일에서_빠지거나_바뀐_제품을_반영한다() throws Exception {
        ObjectNode doc = (ObjectNode) Json.MAPPER.readTree(new ClassPathResource("import/test-food-products.json").getContentAsString(StandardCharsets.UTF_8));
        ArrayNode list = (ArrayNode) doc.get("products");
        list.remove(2);
        ((ObjectNode) list.get(0)).put("name", "시험 양조간장");
        Path tmp = Files.createTempFile("food", ".json");
        Files.writeString(tmp, Json.write(doc));
        int[] r = foodImporter.run(new FileSystemResource(tmp));
        assertThat(r).containsExactly(0, 1, 1);
        assertThat(foods.findById("8801007000011").orElseThrow().getName()).isEqualTo("시험 양조간장");
        assertThat(foods.existsById("0860006940416")).isFalse();
    }

    @Test @Order(5)
    void 공개_레시피의_공식_영양은_인원수만큼_곱해_넣고_자동계산으로_덮지_않는다() throws Exception {
        ObjectNode doc = (ObjectNode) Json.MAPPER.readTree(new ClassPathResource("import/test-public-recipes.json").getContentAsString(StandardCharsets.UTF_8));
        ArrayNode all = (ArrayNode) doc.get("recipes");
        ObjectNode one = (ObjectNode) all.get(0).deepCopy();
        one.put("originalId", "US-USDA-test-official");
        one.put("servings", 2);
        one.put("officialKcal", 150);
        one.putObject("officialNutrition").put("kcal", 150).put("carbs", 7.0).put("protein", 15.0).put("fat", 6.0).put("sodiumMg", 289);
        one.put("hash", "official-test-1");
        all.removeAll();
        all.add(one);
        Path tmp = Files.createTempFile("pub", ".json");
        Files.writeString(tmp, Json.write(doc));
        recipeImporter.run(new FileSystemResource(tmp));
        Recipe r = recipes.findAll().stream().filter(x -> "US-USDA-test-official".equals(x.getSourceOriginalId())).findFirst().orElseThrow();
        assertThat(r.getNutrition()).isNotNull();
        assertThat(r.getNutrition().kcal()).isEqualTo(300);
        assertThat(r.getNutrition().protein()).isEqualTo(30.0);
        assertThat(r.getNutrition().sodiumMg()).isEqualTo(578);
        assertThat(r.getNutrition().source()).startsWith("출처 공식값: ");
        assertThat(r.isNutritionAuto()).isFalse();
        assertThat(r.getKcalPerServing()).isEqualTo(150);

        // 원본에서 공식 영양이 빠지면 공식값을 지운다
        one.remove("officialNutrition");
        one.put("hash", "official-test-2");
        Files.writeString(tmp, Json.write(doc));
        recipeImporter.run(new FileSystemResource(tmp));
        Recipe again = recipes.findById(r.getId()).orElseThrow();
        assertThat(again.getNutrition() == null || !again.getNutrition().source().startsWith("출처 공식값: ")).isTrue();
    }

    @Test @Order(6)
    void 단계_사진은_서버_안_경로만_주소로_바꾸고_바깥_주소는_버린다() throws Exception {
        ObjectNode doc = (ObjectNode) Json.MAPPER.readTree(new ClassPathResource("import/test-public-recipes.json").getContentAsString(StandardCharsets.UTF_8));
        ArrayNode all = (ArrayNode) doc.get("recipes");
        ObjectNode one = (ObjectNode) all.get(0).deepCopy();
        one.put("originalId", "KR-MFDS-test-step-images");
        ArrayNode steps = (ArrayNode) one.get("steps");
        assertThat(steps.size()).isGreaterThanOrEqualTo(3);
        ((ObjectNode) steps.get(0)).put("image", "/seed/public/kr-steps/90001-1.webp");
        ((ObjectNode) steps.get(1)).put("image", "https://example.com/x.png");
        ((ObjectNode) steps.get(2)).put("image", "/seed/public/../secret.webp");
        one.put("hash", "step-images-1");
        all.removeAll();
        all.add(one);
        Path tmp = Files.createTempFile("pub", ".json");
        Files.writeString(tmp, Json.write(doc));
        recipeImporter.run(new FileSystemResource(tmp));
        Recipe r = recipes.findAll().stream().filter(x -> "KR-MFDS-test-step-images".equals(x.getSourceOriginalId())).findFirst().orElseThrow();
        assertThat(r.getSteps().get(0).imageUrl()).endsWith("/seed/public/kr-steps/90001-1.webp").startsWith("http");
        assertThat(r.getSteps().get(1).imageUrl()).isNull();
        assertThat(r.getSteps().get(2).imageUrl()).isNull();
        JsonNode d = get("/recipes/" + r.getId());
        if (!d.path("locked").asBoolean()) {
            assertThat(d.get("steps").get(0).get("imageUrl").asText()).endsWith("/seed/public/kr-steps/90001-1.webp");
        }
    }

    @Test @Order(7)
    void 참고_사진은_저작자_라이선스와_함께_보이고_위키미디어가_아닌_출처는_버린다() throws Exception {
        ObjectNode doc = (ObjectNode) Json.MAPPER.readTree(new ClassPathResource("import/test-public-recipes.json").getContentAsString(StandardCharsets.UTF_8));
        ArrayNode all = (ArrayNode) doc.get("recipes");
        ObjectNode good = (ObjectNode) all.get(0).deepCopy();
        good.put("originalId", "KR-TEST-commons-good");
        good.put("cover", "/seed/public/commons/abc.webp");
        good.putObject("coverCredit").put("author", "Kim").put("license", "CC BY-SA 4.0")
                .put("licenseUrl", "https://creativecommons.org/licenses/by-sa/4.0").put("sourceUrl", "https://commons.wikimedia.org/wiki/File:Gat-gimchi.jpg");
        good.put("hash", "commons-1");
        ObjectNode bad = good.deepCopy();
        bad.put("originalId", "KR-TEST-commons-bad");
        ((ObjectNode) bad.get("coverCredit")).put("sourceUrl", "https://example.com/x.jpg");
        all.removeAll();
        all.add(good);
        all.add(bad);
        Path tmp = Files.createTempFile("pub", ".json");
        Files.writeString(tmp, Json.write(doc));
        recipeImporter.run(new FileSystemResource(tmp));
        Recipe g = recipes.findAll().stream().filter(x -> "KR-TEST-commons-good".equals(x.getSourceOriginalId())).findFirst().orElseThrow();
        Recipe b = recipes.findAll().stream().filter(x -> "KR-TEST-commons-bad".equals(x.getSourceOriginalId())).findFirst().orElseThrow();
        assertThat(g.getCoverCredit()).isNotNull();
        assertThat(g.getCoverCredit().license()).isEqualTo("CC BY-SA 4.0");
        assertThat(g.getCoverCredit().site()).isEqualTo("Wikimedia Commons");
        assertThat(g.getCoverCredit().match()).isEqualTo("SAME");
        assertThat(b.getCoverCredit()).isNull();
        JsonNode d = get("/recipes/" + g.getId());
        assertThat(d.get("source").get("coverCredit").get("sourceUrl").asText()).isEqualTo("https://commons.wikimedia.org/wiki/File:Gat-gimchi.jpg");
        assertThat(d.get("source").get("coverCredit").get("author").asText()).isEqualTo("Kim");
    }
}
