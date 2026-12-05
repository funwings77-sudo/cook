package com.sotdam.api.seed;

import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.Json;
import com.sotdam.api.discovery.DiscoveryDtos;
import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.DiscoveryDtos.Nutrition100g;
import com.sotdam.api.discovery.DiscoveryDtos.Substitute;
import com.sotdam.api.discovery.GuideService;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.discovery.ProductInfoService;
import com.sotdam.api.discovery.RecipeDerivation;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;

/**
 * v3(B1) 시드: 재료 사전(seed/ingredients-*.txt), 가이드(seed/guides.json), 가격 비교용 상품 정보,
 * 그리고 모든 레시피의 파생 필드(알레르기·식단·재료비·식단 역할·자동 영양) 다시 계산. 이미 있으면 건너뛴다(멱등).
 */
@Component
@Order(20)
@ConditionalOnProperty(name = "sotdam.seed.enabled", havingValue = "true")
public class DiscoverySeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DiscoverySeeder.class);

    private final IngredientService ingredients;
    private final GuideService guides;
    private final RecipeDerivation derivation;
    private final CommerceRepos.Products products;
    private final ProductInfoService productInfo;
    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final PasswordEncoder encoder;

    public DiscoverySeeder(IngredientService ingredients, GuideService guides, RecipeDerivation derivation, CommerceRepos.Products products,
                           ProductInfoService productInfo, UserRepository users, CreatorProfileRepository profiles, PasswordEncoder encoder) {
        this.ingredients = ingredients;
        this.guides = guides;
        this.derivation = derivation;
        this.products = products;
        this.productInfo = productInfo;
        this.users = users;
        this.profiles = profiles;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        if (ingredients.count() == 0) {
            List<IngredientInfo> list = loadCatalog();
            ingredients.saveAll(list);
            log.info("재료 사전 시드: {}개", list.size());
        } else {
            ingredients.reload();
        }
        if (guides.count() == 0) seedGuides();
        seedProducts();
        int n = derivation.recomputeAll();
        log.info("레시피 파생 필드 다시 계산: {}개", n);
    }

    // ───────── 재료 사전 ─────────

    static List<IngredientInfo> loadCatalog() throws IOException {
        Resource[] files = new PathMatchingResourcePatternResolver().getResources("classpath*:seed/ingredients-*.txt");
        Arrays.sort(files, Comparator.comparing(r -> String.valueOf(r.getFilename())));
        List<String[]> rows = new ArrayList<>();
        for (Resource f : files) {
            try (InputStream in = f.getInputStream()) {
                int lineNo = 0;
                for (String line : new String(in.readAllBytes(), StandardCharsets.UTF_8).split("\r?\n")) {
                    lineNo++;
                    String t = line.strip();
                    if (t.isEmpty() || t.startsWith("#")) continue;
                    String[] c = t.split("\\s*\\|\\s*", -1);
                    if (c.length != 13) throw new IllegalStateException(f.getFilename() + ":" + lineNo + " 열이 13개가 아니에요(" + c.length + ")");
                    rows.add(c);
                }
            }
        }
        Map<String, String> nameToSlug = new HashMap<>();
        for (String[] c : rows) nameToSlug.put(c[1].replace(" ", ""), c[0]);
        List<IngredientInfo> out = new ArrayList<>();
        for (String[] c : rows) out.add(parse(c, nameToSlug));
        return out;
    }

    static IngredientInfo parse(String[] c, Map<String, String> nameToSlug) {
        String slug = c[0], name = c[1], group = c[2];
        List<String> allergens = list(c[3], ",");
        Set<String> notDiets = new HashSet<>();
        for (String f : list(c[4], ",")) if (f.startsWith("!")) notDiets.add(f.substring(1));
        String[] n = c[5].split(",");
        Nutrition100g per = new Nutrition100g(d(n[0]), d(n[1]), d(n[2]), d(n[3]), d(n[4]));
        Integer price = c[6].equals("-") ? null : Integer.parseInt(c[6]);
        Map<String, Double> gpu = new LinkedHashMap<>();
        for (String kv : list(c[7], ",")) { String[] p = kv.split("="); gpu.put(p[0].trim(), d(p[1])); }
        List<Integer> months = new ArrayList<>();
        for (String m : list(c[8], ",")) months.add(Integer.parseInt(m));
        Map<String, List<String>> aliases = new LinkedHashMap<>();
        for (String lang : list(c[9], ";")) {
            int eq = lang.indexOf('=');
            aliases.put(lang.substring(0, eq).trim(), list(lang.substring(eq + 1), ","));
        }
        List<Substitute> subs = new ArrayList<>();
        for (String s : list(c[12], ";")) {
            String[] p = s.split("~", -1);
            subs.add(new Substitute(p[0].trim(), nameToSlug.get(p[0].trim().replace(" ", "")), p.length > 1 ? p[1].trim() : "1:1", p.length > 2 ? p[2].trim() : ""));
        }
        boolean meat = "MEAT".equals(group), seafood = "SEAFOOD".equals(group);
        List<String> diets = new ArrayList<>();
        if (!meat && !seafood && !allergens.contains("EGG") && !allergens.contains("MILK") && !notDiets.contains("VEGAN")) diets.add("VEGAN");
        if (!meat && !seafood && !notDiets.contains("VEGETARIAN")) diets.add("VEGETARIAN");
        if (!meat && !notDiets.contains("PESCATARIAN")) diets.add("PESCATARIAN");
        if (!allergens.contains("WHEAT") && !notDiets.contains("GLUTEN_FREE")) diets.add("GLUTEN_FREE");
        if (!allergens.contains("MILK") && !notDiets.contains("DAIRY_FREE")) diets.add("DAIRY_FREE");
        if (per.carbs() <= 10 && !notDiets.contains("LOW_CARB")) diets.add("LOW_CARB");
        return new IngredientInfo(slug, name, aliases, group, allergens, diets, per, price, gpu, months,
                list(c[10], ";"), list(c[11], ";"), subs, IngredientService.SOURCE);
    }

    private static double d(String s) { return Double.parseDouble(s.trim()); }

    private static List<String> list(String s, String sep) {
        if (s == null || s.isBlank() || s.trim().equals("-")) return new ArrayList<>();
        List<String> out = new ArrayList<>();
        for (String p : s.split(java.util.regex.Pattern.quote(sep))) if (!p.isBlank()) out.add(p.trim());
        return out;
    }

    // ───────── 가이드 ─────────

    record GuideSeed(String slug, String type, String title, String summary, String region, Integer minutes, List<String> tags,
                     List<DiscoveryDtos.GuideSection> sections, List<String> sources, List<String> relatedRecipeSlugs) {}

    void seedGuides() throws IOException {
        Resource r = new PathMatchingResourcePatternResolver().getResource("classpath:seed/guides.json");
        List<GuideSeed> list;
        try (InputStream in = r.getInputStream()) {
            list = Json.read(new String(in.readAllBytes(), StandardCharsets.UTF_8), new TypeReference<List<GuideSeed>>() {});
        }
        for (GuideSeed g : list) {
            guides.save(g.slug(), new DiscoveryDtos.GuideInput(g.slug(), g.type(), g.title(), g.summary(), null, g.region(), g.minutes(), g.tags(),
                    g.sections(), g.sources(), "PUBLISHED", guides.idsForSlugs(g.relatedRecipeSlugs())));
        }
        log.info("가이드 시드: {}개", list.size());
    }

    // ───────── 가격 비교용 상품 정보 ─────────

    void seedProducts() {
        boolean already = products.findByActiveTrueOrderByIdDesc().stream().anyMatch(p -> "nuruk".equals(p.getIngredientSlug()));
        if (already) return;
        User biz = users.findByEmailIgnoreCase("business@sotdam.dev").orElse(null);
        if (biz == null) return; // 기본 시드가 없는 환경
        IngredientInfo nuruk = ingredients.find("nuruk").orElse(null);
        DiscoveryDtos.ProductNutrition nurukN = nuruk == null || nuruk.per100g() == null ? null
                : new DiscoveryDtos.ProductNutrition(nuruk.per100g().kcal(), nuruk.per100g().carbs(), nuruk.per100g().protein(), nuruk.per100g().fat(),
                nuruk.per100g().sodiumMg(), "100g");
        for (Product p : products.findBySellerIdOrderByIdDesc(biz.getId())) {
            if (p.getTitle().startsWith("전통 누룩")) productInfo.apply(p, new ProductInfoService.InfoBody(500, "nuruk", nurukN, List.of("WHEAT"), "통밀(국산) 100%"));
            if (p.getTitle().contains("생막걸리")) productInfo.apply(p, new ProductInfoService.InfoBody(1500, "makgeolli",
                    new DiscoveryDtos.ProductNutrition(46, 1.8, 1.6, 0.1, 5, "100ml"), List.of("WHEAT"), "쌀(국산), 누룩(밀), 정제수"));
        }
        product(biz, "전통 누룩 1kg 대용량", 16_000, 1000, "nuruk", nurukN, List.of("WHEAT"), "통밀(국산) 100%");

        User mill = users.findByEmailIgnoreCase("nuruk@sotdam.dev").orElseGet(() -> {
            User u = new User();
            u.setEmail("nuruk@sotdam.dev"); u.setPasswordHash(encoder.encode(DataSeeder.PASSWORD)); u.setDisplayName("우리밀 누룩방");
            u.setRoles("USER,BUSINESS"); u.setAdultVerified(true); u.setBirthDate(LocalDate.of(1985, 3, 1));
            return users.save(u);
        });
        if (profiles.findById(mill.getId()).isEmpty()) {
            CreatorProfile p = new CreatorProfile();
            p.setUserId(mill.getId()); p.setHandle("nurukbang"); p.setKind("BUSINESS"); p.setVerified(false); p.setDataLicenseOptIn(false);
            p.setBusinessRegNo("2345678901"); p.setFollowers(120); p.setPayoutBank("예시은행"); p.setPayoutAccountMasked("********5678");
            profiles.save(p);
        }
        product(mill, "우리밀 막누룩 1kg", 15_000, 1000, "nuruk", nurukN, List.of("WHEAT"), "우리밀(국산) 100%");
        product(mill, "이화곡(쌀누룩 덩이) 300g", 14_000, 300, "ihwagok", null, List.of(), "멥쌀(국산) 100%");
        product(mill, "보리 엿기름 500g", 6_500, 500, "malt", null, List.of(), "겉보리(국산) 100%");
        log.info("가격 비교용 상품 정보 시드 완료");
    }

    private void product(User seller, String title, long price, int grams, String slug, DiscoveryDtos.ProductNutrition n, List<String> allergens, String text) {
        Product p = new Product();
        p.setSellerId(seller.getId()); p.setTitle(title); p.setPriceKrw(price); p.setCategory("FOOD"); p.setAdultOnly(false); p.setStock(60);
        productInfo.apply(p, new ProductInfoService.InfoBody(grams, slug, n, allergens, text));
        products.save(p);
    }
}
