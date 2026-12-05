package com.sotdam.api.kitchen;

import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 장보기 목록. 같은 재료는 한 줄로 합치고(둘 다 그램이 있으면 그램 합계, 아니면 분량을 " + "로 이어 붙임),
 * 매대(aisle)별로 나누고, 예상 가격(추정)과 마켓 상품을 붙인다.
 */
@Service
public class ShoppingService {
    public static final List<String> AISLE_ORDER = List.of("PRODUCE", "MEAT_SEAFOOD", "DAIRY_EGG", "GRAIN_BAKERY", "SEASONING", "FROZEN", "DRINK_LIQUOR", "ETC");
    private static final int MAX_ITEMS = 300;

    public record ProductRef(long id, String title, long priceKrw) {}
    public record ItemView(long id, String name, String amount, Double grams, String aisle, boolean checked,
                           List<ShoppingItem.RecipeRef> recipes, Long estPriceKrw, ProductRef product) {}
    public record ListView(List<ItemView> items, long estTotalKrw, String updatedAt) {}

    private final ShoppingItem.Repo items;
    private final UserRepository users;
    private final CommerceRepos.Products products;
    private final RecipeFacts facts;
    private final IngredientBridge dictionary;

    public ShoppingService(ShoppingItem.Repo items, UserRepository users, CommerceRepos.Products products, RecipeFacts facts,
                           IngredientBridge dictionary) {
        this.items = items;
        this.users = users;
        this.products = products;
        this.facts = facts;
        this.dictionary = dictionary;
    }

    private User user(long uid) { return users.findById(uid).orElseThrow(ApiException::unauthorized); }

    @Transactional(readOnly = true)
    public ListView view(long uid) {
        List<ShoppingItem> list = items.findByUserIdOrderByIdAsc(uid);
        Map<Long, Product> byId = new LinkedHashMap<>();
        for (ShoppingItem i : list) if (i.getProductId() != null) products.findById(i.getProductId()).ifPresent(p -> byId.put(p.getId(), p));
        List<ItemView> views = list.stream()
                .sorted(Comparator.comparingInt((ShoppingItem i) -> AISLE_ORDER.indexOf(i.getAisle())).thenComparing(ShoppingItem::getId))
                .map(i -> {
                    Product p = i.getProductId() == null ? null : byId.get(i.getProductId());
                    return new ItemView(i.getId(), i.getName(), i.getAmount(), i.getGrams(), i.getAisle(), i.isChecked(), i.getRecipes(),
                            i.getEstPriceKrw(), p == null ? null : new ProductRef(p.getId(), p.getTitle(), p.getPriceKrw()));
                }).toList();
        long total = list.stream().filter(i -> !i.isChecked() && i.getEstPriceKrw() != null).mapToLong(ShoppingItem::getEstPriceKrw).sum();
        Instant updated = list.stream().map(ShoppingItem::getUpdatedAt).max(Comparator.naturalOrder()).orElse(Instant.now());
        return new ListView(views, total, updated.toString());
    }

    /** 이 사용자가 살 수 있는 마켓 상품(재료 이름이 상품명에 들어 있음) */
    private List<Product> catalog(User u) {
        return products.findByActiveTrueOrderByIdDesc().stream()
                .filter(p -> p.getStock() > 0 && List.of("FOOD", "MEALKIT", "TRADITIONAL_LIQUOR").contains(p.getCategory()))
                .filter(p -> !p.isAdultOnly() || u.isAdultVerified()).toList();
    }

    static Long matchProduct(String name, List<Product> catalog) {
        String k = FoodFacts.key(name);
        if (k.length() < 2) return null;
        return catalog.stream().filter(p -> FoodFacts.key(p.getTitle()).contains(k))
                .min(Comparator.comparingLong(Product::getPriceKrw)).map(Product::getId).orElse(null);
    }

    private void enrich(ShoppingItem i, List<Product> catalog) {
        i.setNameKey(FoodFacts.key(i.getName()));
        i.setAisle(dictionary.aisle(i.getName()));
        i.setEstPriceKrw(dictionary.estPrice(i.getName(), i.getGrams(), i.getAmount()));
        if (i.getProductId() == null) i.setProductId(matchProduct(i.getName(), catalog));
    }

    /** 같은 재료(체크 안 한 줄)가 있으면 합치고, 없으면 새 줄 */
    private void merge(long uid, List<ShoppingItem> current, String name, String amount, Double grams, ShoppingItem.RecipeRef ref, List<Product> catalog) {
        String key = FoodFacts.key(name);
        if (key.isEmpty()) return;
        ShoppingItem same = current.stream().filter(i -> !i.isChecked() && key.equals(i.getNameKey())).findFirst().orElse(null);
        if (same == null) {
            if (current.size() >= MAX_ITEMS) throw ApiException.invalid("장보기 목록은 " + MAX_ITEMS + "개까지예요");
            ShoppingItem n = new ShoppingItem();
            n.setUserId(uid); n.setName(name.trim()); n.setAmount(blankToNull(amount)); n.setGrams(grams);
            if (ref != null) n.getRecipes().add(ref);
            enrich(n, catalog);
            items.save(n);
            current.add(n);
            return;
        }
        if (same.getGrams() != null && grams != null) {
            same.setGrams(same.getGrams() + grams);
            same.setAmount(FoodFacts.fmt(same.getGrams()) + "g");
        } else {
            String a = blankToNull(same.getAmount()), b = blankToNull(amount);
            same.setAmount(a == null ? b : b == null ? a : a + " + " + b);
            same.setGrams(null);
        }
        if (ref != null && same.getRecipes().stream().noneMatch(x -> x.id() == ref.id())) {
            List<ShoppingItem.RecipeRef> refs = new ArrayList<>(same.getRecipes());
            refs.add(ref);
            same.setRecipes(refs);
        }
        enrich(same, catalog);
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.trim(); }

    @Transactional
    public ListView add(long uid, String name, String amount) {
        if (name == null || name.isBlank()) throw ApiException.invalid("재료 이름을 적어 주세요");
        if (name.length() > 100 || (amount != null && amount.length() > 100)) throw ApiException.invalid("너무 길어요(100자까지)");
        User u = user(uid);
        merge(uid, new ArrayList<>(items.findByUserIdOrderByIdAsc(uid)), name, amount, null, null, catalog(u));
        return view(uid);
    }

    @Transactional
    public ListView fromRecipe(long uid, long recipeId, Integer servings, boolean skipPantry) {
        Recipe r = facts.usable(recipeId, uid);
        addRecipe(user(uid), r, servings, skipPantry);
        return view(uid);
    }

    /** 식단 → 장보기에서도 쓴다 */
    @Transactional
    public void addRecipe(User u, Recipe r, Integer servings, boolean skipPantry) {
        if (servings != null && (servings < 1 || servings > 50)) throw ApiException.invalid("인원은 1~50명이에요");
        double factor = servings == null ? 1.0 : servings / (double) Math.max(1, r.getServings());
        Set<String> pantry = new LinkedHashSet<>();
        if (skipPantry) u.getPantry().forEach(p -> pantry.add(FoodFacts.key(p)));
        List<ShoppingItem> current = new ArrayList<>(items.findByUserIdOrderByIdAsc(u.getId()));
        List<Product> catalog = catalog(u);
        var ref = new ShoppingItem.RecipeRef(r.getId(), r.getTitle());
        for (RecipeDtos.Ingredient i : r.getIngredients()) {
            if (i.name() == null || i.name().isBlank() || FoodFacts.skipInShopping(i.name())) continue;
            String k = FoodFacts.key(i.name());
            if (skipPantry && pantry.stream().anyMatch(p -> !p.isEmpty() && k.contains(p))) continue;
            Double grams = i.grams() == null ? null : Math.round(i.grams() * factor * 10) / 10.0;
            merge(u.getId(), current, i.name(), FoodFacts.scaleAmount(i.household(), factor), grams, ref, catalog);
        }
    }

    private ShoppingItem mine(long uid, long id) {
        return items.findById(id).filter(i -> i.getUserId() == uid).orElseThrow(() -> ApiException.notFound("장보기 항목"));
    }

    @Transactional
    public ListView update(long uid, long id, Boolean checked, String name, String amount) {
        ShoppingItem i = mine(uid, id);
        if (checked != null) i.setChecked(checked);
        if (name != null) {
            if (name.isBlank() || name.length() > 100) throw ApiException.invalid("재료 이름은 1~100자예요");
            i.setName(name.trim());
            i.setProductId(null);
        }
        if (amount != null) {
            if (amount.length() > 100) throw ApiException.invalid("분량은 100자까지예요");
            i.setAmount(blankToNull(amount));
            i.setGrams(null);
        }
        if (name != null || amount != null) enrich(i, catalog(user(uid)));
        i.setUpdatedAt(Instant.now());
        return view(uid);
    }

    @Transactional
    public ListView remove(long uid, long id) {
        items.delete(mine(uid, id));
        return view(uid);
    }

    @Transactional
    public ListView clearChecked(long uid) {
        items.deleteAll(items.findByUserIdOrderByIdAsc(uid).stream().filter(ShoppingItem::isChecked).toList());
        return view(uid);
    }

    @Transactional
    public ListView checkedToPantry(long uid) {
        User u = user(uid);
        List<ShoppingItem> checked = items.findByUserIdOrderByIdAsc(uid).stream().filter(ShoppingItem::isChecked).toList();
        Set<String> pantry = new LinkedHashSet<>(u.getPantry());
        for (ShoppingItem i : checked) {
            String k = FoodFacts.key(i.getName());
            if (pantry.stream().noneMatch(p -> FoodFacts.key(p).equals(k))) pantry.add(i.getName());
        }
        u.setPantry(pantry.stream().limit(100).toList());
        items.deleteAll(checked);
        return view(uid);
    }

    public record CartItem(long productId, int qty) {}

    @Transactional(readOnly = true)
    public List<CartItem> cartItems(long uid) {
        Map<Long, Integer> qty = new LinkedHashMap<>();
        for (ShoppingItem i : items.findByUserIdOrderByIdAsc(uid))
            if (!i.isChecked() && i.getProductId() != null) qty.merge(i.getProductId(), 1, Integer::sum);
        return qty.entrySet().stream().filter(e -> products.findById(e.getKey()).map(Product::isActive).orElse(false))
                .map(e -> new CartItem(e.getKey(), e.getValue())).toList();
    }
}
