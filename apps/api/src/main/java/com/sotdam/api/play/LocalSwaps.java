package com.sotdam.api.play;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeRepository;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 우리 동네 재료로 바꾸기: 한국 마트에서 구하기 어려운 재료 → 살 수 있는 재료와, 바꾸면 달라지는 맛(play/local-swaps.txt) */
@Component
public class LocalSwaps {
    public record Option(String name, String ratio, String taste, /** 새로 들어오는 알레르기 식품(없으면 null) */ String allergen) {}
    public record Swap(String ingredient, List<Option> options) {}
    record Entry(List<String> names, List<String> except, List<Option> options) {}

    private final List<Entry> entries;
    private final RecipeRepository recipes;

    public LocalSwaps(RecipeRepository recipes) throws IOException {
        this.recipes = recipes;
        this.entries = parse(new ClassPathResource("play/local-swaps.txt").getContentAsString(StandardCharsets.UTF_8));
    }

    static List<Entry> parse(String text) {
        List<Entry> out = new ArrayList<>();
        for (String line : text.split("\\R")) {
            if (line.isBlank() || line.startsWith("#")) continue;
            String[] c = line.split("\\s*\\|\\s*");
            List<Option> opts = new ArrayList<>();
            for (String o : c[1].split("\\s*;\\s*")) {
                String[] f = o.split("\\s*~\\s*");
                if (f.length < 3) throw new IllegalStateException("재료 바꾸기 줄이 올바르지 않아요: " + line);
                opts.add(new Option(f[0], f[1], f[2], f.length > 3 && !f[3].isBlank() ? f[3] : null));
            }
            List<String> names = Arrays.stream(c[0].split(",")).map(LocalSwaps::key).toList();
            out.add(new Entry(names.stream().filter(n -> !n.startsWith("!")).toList(), names.stream().filter(n -> n.startsWith("!")).map(n -> n.substring(1)).toList(), opts));
        }
        return out;
    }

    private static String key(String s) { return s.toLowerCase(Locale.ROOT).replaceAll("\\s+", ""); }

    /** 괄호 설명은 빼고 본다("샬롯(작은 양파)"). 여러 이름이 맞으면 더 긴 이름 */
    List<Option> find(String ingredient) {
        String plain = ingredient.replaceAll("\\([^)]*\\)", " ");
        String k = key(plain);
        List<String> words = List.of(plain.strip().split("\\s+")); // 한 글자 이름(딜)은 낱말이 똑같을 때만
        Entry best = null;
        int len = 0;
        for (Entry e : entries) {
            if (e.except().stream().anyMatch(k::contains)) continue;
            for (String n : e.names()) if (n.length() > len && (n.length() == 1 ? words.contains(n) : k.contains(n))) { best = e; len = n.length(); }
        }
        return best == null ? List.of() : best.options();
    }

    @Transactional(readOnly = true)
    public List<Swap> forRecipe(long id) {
        Recipe r = recipes.findById(id).filter(x -> "PUBLISHED".equals(x.getStatus()) && !x.isAdultOnly()).orElseThrow(() -> ApiException.notFound("레시피"));
        List<Swap> out = new ArrayList<>();
        for (var i : r.getIngredients()) {
            List<Option> o = find(i.name());
            if (!o.isEmpty() && out.stream().noneMatch(s -> s.ingredient().equals(i.name()))) out.add(new Swap(i.name(), o));
        }
        return out;
    }
}
