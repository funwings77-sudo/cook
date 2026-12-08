package com.sotdam.api.brew;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * v4 B2 재료 재고: 목록·추가·수정·삭제·수량 조정·레시피만큼 빼기.
 * 부족 알림(INVENTORY_LOW): lowAt 아래로 내려가는 순간 한 번(다시 lowAt 이상으로 채우면 다음에 또 알림).
 * 유통기한 알림(INVENTORY_EXPIRING): 매일 아침 9시(KST), 7일 안에 기한이 되는(또는 지난) 재료가 있으면 사용자마다 하루 한 번.
 */
@RestController
@RequestMapping("/api/v1/me/inventory")
public class InventoryController {
    public static final Set<String> CATEGORIES = Set.of("BREWING", "BAKING", "FERMENTING", "GENERAL");
    public static final Set<String> UNITS = Set.of("g", "kg", "ml", "L", "ea");

    public record ItemView(long id, String name, String ingredientSlug, String category, double qty, String unit, Double lowAt,
                           String bestBefore, String lot, String note, String updatedAt, boolean low, boolean expiringSoon) {}
    public record ItemInput(String name, String ingredientSlug, String category, Double qty, String unit, Double lowAt,
                            String bestBefore, String lot, String note) {}
    public record AdjustBody(Double delta, String reason) {}
    public record UseBody(Long recipeId, Integer servings, Boolean dryRun) {}
    public record Used(long itemId, String name, double qty, String unit) {}
    public record Missing(String name, double needG) {}
    public record UseResult(List<Used> used, List<Missing> missing) {}

    private final InventoryItem.Repo repo;
    private final RecipeRepository recipes;
    private final IngredientService ingredients;
    private final NotificationService notifications;
    private final Viewers viewers;

    public InventoryController(InventoryItem.Repo repo, RecipeRepository recipes, IngredientService ingredients, NotificationService notifications,
                               Viewers viewers) {
        this.repo = repo;
        this.recipes = recipes;
        this.ingredients = ingredients;
        this.notifications = notifications;
        this.viewers = viewers;
    }

    static ItemView view(InventoryItem i) {
        return new ItemView(i.getId(), i.getName(), i.getIngredientSlug(), i.getCategory(), round(i.getQty()), i.getUnit(), i.getLowAt(),
                i.getBestBefore() == null ? null : i.getBestBefore().toString(), i.getLot(), i.getNote(), i.getUpdatedAt().toString(),
                i.low(), i.expiringSoon(Months.today()));
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ItemView> list(@RequestParam(required = false) String category) {
        return repo.findByUserIdOrderByNameAsc(CurrentUser.id()).stream()
                .filter(i -> category == null || category.isBlank() || category.equals(i.getCategory()))
                .map(InventoryController::view).toList();
    }

    @PostMapping
    @Transactional
    public ItemView create(@RequestBody ItemInput in) {
        InventoryItem i = new InventoryItem();
        i.setUserId(CurrentUser.id());
        apply(i, in);
        repo.save(i);
        checkLow(i);
        return view(i);
    }

    @PutMapping("/{id}")
    @Transactional
    public ItemView update(@PathVariable long id, @RequestBody ItemInput in) {
        InventoryItem i = own(id);
        apply(i, in);
        checkLow(i);
        return view(i);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable long id) { repo.delete(own(id)); }

    @PostMapping("/{id}/adjust")
    @Transactional
    public ItemView adjust(@PathVariable long id, @RequestBody AdjustBody b) {
        InventoryItem i = own(id);
        if (b == null || b.delta() == null || b.delta().isNaN() || b.delta().isInfinite()) throw ApiException.invalid("바꿀 수량(delta)을 적어 주세요");
        if (b.reason() != null && b.reason().length() > 100) throw ApiException.invalid("사유는 100자까지예요");
        double next = round(i.getQty() + b.delta());
        if (next < 0) throw ApiException.invalid("남은 양(" + fmt(i.getQty()) + i.getUnit() + ")보다 많이 뺄 수 없어요");
        if (next > 1_000_000) throw ApiException.invalid("수량은 1,000,000까지예요");
        i.setQty(next);
        i.setUpdatedAt(Instant.now());
        checkLow(i);
        return view(i);
    }

    /** 레시피 재료만큼 빼기: 재료 사전 slug가 같은 재고 → 이름이 같거나 서로 포함하는 재고 순으로 맞추고, g·kg·ml·L·개를 바꿔 계산(1ml ≈ 1g). */
    @PostMapping("/use-recipe")
    @Transactional
    public UseResult useRecipe(@RequestBody UseBody b) {
        long uid = CurrentUser.id();
        if (b == null || b.recipeId() == null) throw ApiException.invalid("레시피를 골라 주세요");
        Recipe r = recipes.findById(b.recipeId()).orElseThrow(() -> ApiException.notFound("레시피"));
        boolean owner = r.getCreatorId() != null && r.getCreatorId() == uid;
        if (!"PUBLISHED".equals(r.getStatus()) && !owner) throw ApiException.notFound("레시피");
        if (r.isAdultOnly() && !owner) viewers.requireAdult(uid);
        int base = Math.max(1, r.getServings());
        int servings = b.servings() == null ? base : b.servings();
        if (servings < 1 || servings > 100) throw ApiException.invalid("인원은 1~100명이에요");
        double factor = servings / (double) base;
        boolean dry = Boolean.TRUE.equals(b.dryRun());

        List<InventoryItem> items = repo.findByUserIdOrderByNameAsc(uid);
        Map<Long, Double> left = new HashMap<>();
        items.forEach(i -> left.put(i.getId(), i.getQty()));
        Map<Long, Double> usedByItem = new LinkedHashMap<>();
        List<Missing> missing = new ArrayList<>();
        for (RecipeDtos.Ingredient ing : r.getIngredients()) {
            if (ing.grams() == null || ing.grams() <= 0 || "water".equals(ing.ingredientSlug())) continue;
            double needG = ing.grams() * factor;
            InventoryItem item = match(items, ing, left);
            if (item == null) { missing.add(new Missing(ing.name(), round(needG))); continue; }
            Double perUnit = gramsPerUnit(item);
            if (perUnit == null) { missing.add(new Missing(ing.name(), round(needG))); continue; }
            double needUnits = needG / perUnit;
            double have = left.get(item.getId());
            double take = Math.min(have, needUnits);
            if (take > 0) {
                left.put(item.getId(), have - take);
                usedByItem.merge(item.getId(), take, Double::sum);
            }
            double shortG = (needUnits - take) * perUnit;
            if (shortG > 0.05) missing.add(new Missing(ing.name(), round(shortG)));
        }
        List<Used> used = new ArrayList<>();
        for (InventoryItem i : items) {
            Double take = usedByItem.get(i.getId());
            if (take == null) continue;
            used.add(new Used(i.getId(), i.getName(), round(take), i.getUnit()));
            if (!dry) {
                i.setQty(Math.max(0, round(i.getQty() - take)));
                i.setUpdatedAt(Instant.now());
                checkLow(i);
            }
        }
        return new UseResult(used, missing);
    }

    private InventoryItem match(List<InventoryItem> items, RecipeDtos.Ingredient ing, Map<Long, Double> left) {
        String slug = ing.ingredientSlug();
        if (slug != null) for (InventoryItem i : items) if (slug.equals(i.getIngredientSlug()) && left.get(i.getId()) > 0) return i;
        String n = IngredientService.norm(ing.name());
        if (n.isEmpty()) return null;
        for (InventoryItem i : items) if (IngredientService.norm(i.getName()).equals(n) && left.get(i.getId()) > 0) return i;
        for (InventoryItem i : items) {
            String m = IngredientService.norm(i.getName());
            if (m.length() >= 2 && n.length() >= 2 && (m.contains(n) || n.contains(m)) && left.get(i.getId()) > 0) return i;
        }
        return null;
    }

    /** 재고 단위 1개가 몇 g인지(개는 재료 사전의 '개' 무게, 없으면 계산할 수 없음) */
    private Double gramsPerUnit(InventoryItem i) {
        return switch (i.getUnit()) {
            case "g", "ml" -> 1.0;
            case "kg", "L" -> 1000.0;
            case "ea" -> i.getIngredientSlug() == null ? null : ingredients.find(i.getIngredientSlug())
                    .map(info -> info.gramsPerUnit() == null ? null : info.gramsPerUnit().get("개")).orElse(null);
            default -> null;
        };
    }

    private void apply(InventoryItem i, ItemInput in) {
        if (in == null) throw ApiException.invalid("재고 내용을 보내 주세요");
        if (in.name() == null || in.name().isBlank() || in.name().trim().length() > 80) throw ApiException.invalid("이름을 1~80자로 적어 주세요");
        String category = in.category() == null || in.category().isBlank() ? "GENERAL" : in.category();
        if (!CATEGORIES.contains(category)) throw ApiException.invalid("분류는 BREWING·BAKING·FERMENTING·GENERAL 중 하나예요");
        if (in.unit() == null || !UNITS.contains(in.unit())) throw ApiException.invalid("단위는 g·kg·ml·L·ea 중 하나예요");
        if (in.qty() == null || in.qty().isNaN() || in.qty() < 0 || in.qty() > 1_000_000) throw ApiException.invalid("수량은 0~1,000,000 사이로 적어 주세요");
        if (in.lowAt() != null && (in.lowAt().isNaN() || in.lowAt() < 0 || in.lowAt() > 1_000_000)) throw ApiException.invalid("알림 기준은 0~1,000,000 사이예요");
        if (in.lot() != null && in.lot().length() > 60) throw ApiException.invalid("로트 번호는 60자까지예요");
        if (in.note() != null && in.note().length() > 500) throw ApiException.invalid("메모는 500자까지예요");
        LocalDate bb = null;
        if (in.bestBefore() != null && !in.bestBefore().isBlank()) {
            try { bb = LocalDate.parse(in.bestBefore().length() > 10 ? in.bestBefore().substring(0, 10) : in.bestBefore()); }
            catch (DateTimeParseException e) { throw ApiException.invalid("유통기한은 YYYY-MM-DD 형식이에요"); }
        }
        String slug = blank(in.ingredientSlug());
        if (slug != null && ingredients.find(slug).isEmpty()) throw ApiException.invalid("재료 사전에 없는 재료예요: " + slug);
        if (slug == null) slug = ingredients.matchSlug(in.name()); // 이름으로 사전 재료를 자동 연결(못 찾으면 비워 둠)
        if (bb == null || !bb.equals(i.getBestBefore())) i.setExpiryNotifiedOn(null);
        i.setName(in.name().trim());
        i.setIngredientSlug(slug);
        i.setCategory(category);
        i.setQty(round(in.qty()));
        i.setUnit(in.unit());
        i.setLowAt(in.lowAt());
        i.setBestBefore(bb);
        i.setLot(blank(in.lot()));
        i.setNote(blank(in.note()));
        i.setUpdatedAt(Instant.now());
    }

    /** 부족 기준 아래로 내려간 순간 한 번 알림, 다시 채우면 표시를 푼다 */
    void checkLow(InventoryItem i) {
        if (i.low()) {
            if (!i.isLowNotified()) {
                i.setLowNotified(true);
                notifications.notify(i.getUserId(), "INVENTORY_LOW", "재료가 얼마 남지 않았어요", null,
                        "{name}이(가) {qty}{unit} 남았어요(알림 기준 {lowAt}{unit})",
                        NotificationService.p("name", i.getName(), "qty", fmt(i.getQty()), "unit", i.getUnit(), "lowAt", fmt(i.getLowAt())), "/inventory");
            }
        } else if (i.isLowNotified()) {
            i.setLowNotified(false);
        }
    }

    /** 돌려준 값 = 보낸 알림 수(사용자마다 하루 한 번) */
    @Transactional
    public int runExpiry(LocalDate today) {
        Map<Long, List<InventoryItem>> byUser = new LinkedHashMap<>();
        for (InventoryItem i : repo.findByBestBeforeLessThanEqual(today.plusDays(7))) {
            if (i.getQty() <= 0 || today.equals(i.getExpiryNotifiedOn())) continue;
            byUser.computeIfAbsent(i.getUserId(), k -> new ArrayList<>()).add(i);
        }
        for (var e : byUser.entrySet()) {
            List<InventoryItem> list = e.getValue();
            list.sort(Comparator.comparing(InventoryItem::getBestBefore));
            InventoryItem first = list.getFirst();
            long days = java.time.temporal.ChronoUnit.DAYS.between(today, first.getBestBefore());
            // 틀은 화면 언어로 바꿔 보여 줄 열쇠라 통째로 고른다(packages/shared/src/notificationTemplates.ts와 같음)
            String bodyKey = list.size() > 1
                    ? (days < 0 ? "{name} 기한이 지났어요 외 {more}개 재료의 유통기한이 다가와요" : days == 0 ? "{name} 오늘까지예요 외 {more}개 재료의 유통기한이 다가와요" : "{name} {days}일 남았어요 외 {more}개 재료의 유통기한이 다가와요")
                    : (days < 0 ? "{name} 기한이 지났어요" : days == 0 ? "{name} 오늘까지예요" : "{name} {days}일 남았어요");
            notifications.notify(e.getKey(), "INVENTORY_EXPIRING", "유통기한이 다가오는 재료가 있어요", null,
                    bodyKey, NotificationService.p("name", first.getName(), "days", days, "more", list.size() - 1), "/inventory");
            list.forEach(i -> i.setExpiryNotifiedOn(today));
        }
        return byUser.size();
    }

    private InventoryItem own(long id) {
        InventoryItem i = repo.findById(id).orElseThrow(() -> ApiException.notFound("재고"));
        if (!i.getUserId().equals(CurrentUser.id())) throw ApiException.notFound("재고");
        return i;
    }

    static double round(double v) { return Math.round(v * 100) / 100.0; }

    static String fmt(Double v) {
        if (v == null) return "";
        double r = round(v);
        return r == Math.floor(r) ? String.valueOf((long) r) : String.valueOf(r);
    }

    private static String blank(String s) { return s == null || s.isBlank() ? null : s.trim(); }
}
