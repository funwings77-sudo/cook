package com.sotdam.api.kitchen;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 주간 식단(월요일 시작). 제안은 규칙 기반:
 *  KOREAN_SET = 밥(RICE) + 국(SOUP) + 반찬(SIDE, 없으면 MAIN) / ONE_DISH = 밥·면·메인 한 그릇 / MIXED = 번갈아
 *  - 같은 주에 같은 레시피를 되도록 다시 쓰지 않음(후보가 바닥나면 그때만 반복)
 *  - 인원(people) = 각 끼니의 인분, maxMinutes, 1인 한 끼 예산(budgetPerMealKrw ≥ 1인분 재료비 합), 식단·알레르기
 *  - usePantry: 가진 재료가 많은 레시피 우선
 *  - FREE는 1일치만(limits.suggestDays)
 */
@Service
public class MealPlanService {
    public static final List<String> SLOTS = List.of("BREAKFAST", "LUNCH", "DINNER", "SNACK");

    public record EntryView(long id, String date, String slot, int servings, RecipeDtos.RecipeCard recipe) {}
    public record DayView(String date, List<EntryView> meals) {}
    public record Totals(long costKrw, Integer kcalPerDayAvg, int recipes) {}
    public record Limits(int suggestDays) {}
    public record PlanView(String weekStart, List<DayView> days, Totals totals, Limits limits) {}

    public record SuggestRequest(String weekStart, Integer days, List<String> slots, Integer people, Integer maxMinutes, Long budgetPerMealKrw,
                                 List<String> diets, List<String> allergenFree, Boolean usePantry, Boolean replace, String style) {}

    private final MealEntry.Repo entries;
    private final RecipeRepository recipes;
    private final RecipeFacts facts;
    private final UserRepository users;
    private final EntitlementService entitlements;
    private final ShoppingService shopping;

    public MealPlanService(MealEntry.Repo entries, RecipeRepository recipes, RecipeFacts facts, UserRepository users,
                           EntitlementService entitlements, ShoppingService shopping) {
        this.entries = entries;
        this.recipes = recipes;
        this.facts = facts;
        this.users = users;
        this.entitlements = entitlements;
        this.shopping = shopping;
    }

    public static LocalDate monday(String date) {
        LocalDate d;
        if (date == null || date.isBlank()) d = Months.today();
        else try { d = LocalDate.parse(date); } catch (Exception e) { throw ApiException.invalid("날짜는 YYYY-MM-DD 형식이에요"); }
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    private User user(long uid) { return users.findById(uid).orElseThrow(ApiException::unauthorized); }

    @Transactional(readOnly = true)
    public PlanView view(long uid, String week) {
        LocalDate start = monday(week);
        User u = user(uid);
        List<MealEntry> list = entries.findByUserIdAndMealDateBetweenOrderByMealDateAscIdAsc(uid, start, start.plusDays(6));
        Map<Long, Recipe> cache = new HashMap<>();
        Map<Long, RecipeFacts.Facts> factCache = new HashMap<>();
        List<DayView> days = new ArrayList<>();
        long cost = 0;
        int count = 0, kcalDays = 0;
        long kcalSum = 0;
        for (int i = 0; i < 7; i++) {
            LocalDate d = start.plusDays(i);
            List<EntryView> meals = new ArrayList<>();
            long dayKcal = 0;
            boolean kcalKnown = false;
            for (MealEntry e : list.stream().filter(x -> x.getMealDate().equals(d))
                    .sorted(Comparator.comparingInt((MealEntry x) -> SLOTS.indexOf(x.getSlot())).thenComparing(MealEntry::getId)).toList()) {
                Recipe r = cache.computeIfAbsent(e.getRecipeId(), id -> recipes.findById(id).orElse(null));
                if (!RecipeFacts.visibleTo(r, u)) continue;
                meals.add(new EntryView(e.getId(), d.toString(), e.getSlot(), e.getServings(), facts.card(r, u.getPantry())));
                count++;
                Long cps = factCache.computeIfAbsent(r.getId(), id -> facts.of(r)).costPerServingKrw();
                if (cps != null) cost += cps * e.getServings();
                if (r.getNutrition() != null) { dayKcal += r.getNutrition().kcal(); kcalKnown = true; }
            }
            if (kcalKnown) { kcalSum += dayKcal; kcalDays++; }
            days.add(new DayView(d.toString(), meals));
        }
        return new PlanView(start.toString(), days, new Totals(cost, kcalDays == 0 ? null : (int) (kcalSum / kcalDays), count),
                new Limits(PersonalLimits.suggestDays(entitlements.planOf(uid))));
    }

    private static void checkSlot(String slot) {
        if (slot == null || !SLOTS.contains(slot)) throw ApiException.invalid("끼니는 BREAKFAST·LUNCH·DINNER·SNACK 중 하나예요");
    }

    @Transactional
    public PlanView add(long uid, String date, String slot, Long recipeId, Integer servings) {
        checkSlot(slot);
        if (recipeId == null) throw ApiException.invalid("recipeId가 필요해요");
        LocalDate d;
        try { d = LocalDate.parse(date); } catch (Exception e) { throw ApiException.invalid("날짜는 YYYY-MM-DD 형식이에요"); }
        int s = servings == null ? 2 : servings;
        if (s < 1 || s > 20) throw ApiException.invalid("인분은 1~20이에요");
        facts.usable(recipeId, uid);
        MealEntry e = new MealEntry();
        e.setUserId(uid); e.setMealDate(d); e.setSlot(slot); e.setServings(s); e.setRecipeId(recipeId);
        entries.save(e);
        return view(uid, d.toString());
    }

    @Transactional
    public PlanView remove(long uid, long entryId) {
        MealEntry e = entries.findById(entryId).filter(x -> x.getUserId() == uid).orElseThrow(() -> ApiException.notFound("식단 항목"));
        entries.delete(e);
        return view(uid, e.getMealDate().toString());
    }

    private record Cand(Recipe r, RecipeFacts.Facts f, double have) {}

    @Transactional
    public PlanView suggest(long uid, SuggestRequest q) {
        User u = user(uid);
        LocalDate start = monday(q.weekStart());
        int maxDays = PersonalLimits.suggestDays(entitlements.planOf(uid));
        int days = Math.min(Math.max(q.days() == null ? 7 : q.days(), 1), 7);
        days = Math.min(days, maxDays);
        List<String> slots = q.slots() == null || q.slots().isEmpty() ? List.of("DINNER") : q.slots().stream().distinct().toList();
        slots.forEach(MealPlanService::checkSlot);
        int people = q.people() == null ? 2 : q.people();
        if (people < 1 || people > 20) throw ApiException.invalid("인원은 1~20명이에요");
        String style = q.style() == null ? "KOREAN_SET" : q.style();
        if (!List.of("KOREAN_SET", "ONE_DISH", "MIXED").contains(style)) throw ApiException.invalid("style은 KOREAN_SET·ONE_DISH·MIXED예요");
        boolean usePantry = Boolean.TRUE.equals(q.usePantry());
        List<String> diets = q.diets() == null ? List.of() : q.diets();
        List<String> noAllergens = q.allergenFree() == null ? List.of() : q.allergenFree();
        List<String> avoid = u.getAvoidIngredients().stream().map(String::toLowerCase).toList();

        List<Cand> pool = new ArrayList<>();
        for (Recipe r : recipes.findByStatusAndTextLanguageIsNull("PUBLISHED")) {
            if (!RecipeFacts.visibleTo(r, u)) continue;
            if (avoid.stream().anyMatch(a -> r.getIngredientNames().contains(a))) continue;
            if (q.maxMinutes() != null && r.getTotalMinutes() > q.maxMinutes()) continue;
            RecipeFacts.Facts f = facts.of(r);
            if (!f.diets().containsAll(diets)) continue;
            if (noAllergens.stream().anyMatch(f.allergens()::contains)) continue;
            Integer have = facts.card(r, u.getPantry()).haveCount();
            double ratio = have == null ? 0 : have / (double) Math.max(1, r.getIngredients().size());
            pool.add(new Cand(r, f, ratio));
        }

        Map<Long, Integer> used = new HashMap<>(); // 레시피별 사용 횟수 — 적게 쓴 것부터 돌려 가며
        List<MealEntry> existing = entries.findByUserIdAndMealDateBetweenOrderByMealDateAscIdAsc(uid, start, start.plusDays(6));
        int mealNo = 0;
        for (int i = 0; i < days; i++) {
            LocalDate d = start.plusDays(i);
            for (String slot : slots) {
                List<MealEntry> here = existing.stream().filter(e -> e.getMealDate().equals(d) && e.getSlot().equals(slot)).toList();
                if (!here.isEmpty()) {
                    if (Boolean.TRUE.equals(q.replace())) entries.deleteAll(here);
                    else { here.forEach(e -> used.merge(e.getRecipeId(), 1, Integer::sum)); continue; }
                }
                String mealStyle = "MIXED".equals(style) ? (mealNo % 2 == 0 ? "KOREAN_SET" : "ONE_DISH") : style;
                mealNo++;
                List<Cand> picked = "KOREAN_SET".equals(mealStyle) ? koreanSet(pool, used, q.budgetPerMealKrw(), usePantry) : null;
                if (picked == null) {
                    Cand one = pick(pool, Set.of("RICE", "NOODLE", "MAIN"), used, q.budgetPerMealKrw(), usePantry, Set.of());
                    picked = one == null ? List.of() : List.of(one);
                }
                for (Cand c : picked) {
                    MealEntry e = new MealEntry();
                    e.setUserId(uid); e.setMealDate(d); e.setSlot(slot); e.setServings(people); e.setRecipeId(c.r().getId());
                    entries.save(e);
                    used.merge(c.r().getId(), 1, Integer::sum);
                }
            }
        }
        return view(uid, start.toString());
    }

    private static long cost(Cand c) { return c.f().costPerServingKrw() == null ? 0 : c.f().costPerServingKrw(); }

    /** 밥 + 국 + 반찬(1~2개, 없으면 메인). 밥이나 국 후보가 없거나 예산이 모자라면 null → 한 그릇으로 */
    private List<Cand> koreanSet(List<Cand> pool, Map<Long, Integer> used, Long budget, boolean usePantry) {
        Set<Long> taken = new HashSet<>();
        Cand rice = pick(pool, Set.of("RICE"), used, budget, usePantry, taken);
        if (rice == null) return null;
        taken.add(rice.r().getId());
        Long left = budget == null ? null : budget - cost(rice);
        Cand soup = pick(pool, Set.of("SOUP"), used, left, usePantry, taken);
        if (soup == null) return null;
        taken.add(soup.r().getId());
        left = left == null ? null : left - cost(soup);
        List<Cand> out = new ArrayList<>(List.of(rice, soup));
        Cand side = pick(pool, Set.of("SIDE"), used, left, usePantry, taken);
        if (side == null) side = pick(pool, Set.of("MAIN"), used, left, usePantry, taken);
        if (side != null) {
            out.add(side);
            taken.add(side.r().getId());
            left = left == null ? null : left - cost(side);
            // 반찬 하나 더: 아직 안 쓴 반찬이 있을 때만(반복하지 않음)
            Set<Long> blocked = new HashSet<>(used.keySet());
            blocked.addAll(taken);
            Cand side2 = pick(pool.stream().filter(c -> !blocked.contains(c.r().getId())).toList(), Set.of("SIDE"), used, left, usePantry, taken);
            if (side2 != null) out.add(side2);
        }
        return out;
    }

    private static Cand pick(List<Cand> pool, Set<String> courses, Map<Long, Integer> used, Long budget, boolean usePantry, Set<Long> exclude) {
        Comparator<Cand> order = Comparator.comparing((Cand c) -> used.getOrDefault(c.r().getId(), 0));
        if (usePantry) order = order.thenComparing(Cand::have, Comparator.reverseOrder());
        order = order.thenComparing((Cand c) -> c.r().isVerified(), Comparator.reverseOrder())
                .thenComparing((Cand c) -> c.r().rating(), Comparator.reverseOrder())
                .thenComparing((Cand c) -> c.r().getId());
        return pool.stream().filter(c -> courses.contains(c.f().course()) && !exclude.contains(c.r().getId()))
                .filter(c -> budget == null || cost(c) <= budget)
                .sorted(order).findFirst().orElse(null);
    }

    @Transactional
    public ShoppingService.ListView toShopping(long uid, String weekStart) {
        LocalDate start = monday(weekStart);
        User u = user(uid);
        Map<Long, Integer> servings = new LinkedHashMap<>();
        for (MealEntry e : entries.findByUserIdAndMealDateBetweenOrderByMealDateAscIdAsc(uid, start, start.plusDays(6)))
            servings.merge(e.getRecipeId(), e.getServings(), Integer::sum);
        for (var s : servings.entrySet()) {
            Recipe r = recipes.findById(s.getKey()).orElse(null);
            if (!RecipeFacts.visibleTo(r, u)) continue;
            shopping.addRecipe(u, r, Math.min(50, s.getValue()), true);
        }
        return shopping.view(uid);
    }
}
