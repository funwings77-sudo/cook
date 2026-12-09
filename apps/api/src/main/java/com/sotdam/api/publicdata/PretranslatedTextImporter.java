package com.sotdam.api.publicdata;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.sotdam.api.common.Json;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeText;
import com.sotdam.api.recipe.RecipeTextService;
import com.sotdam.api.recipe.RecipeTitles;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.type.TypeReference;

/**
 * 공개 레시피의 미리 번역한 글(tools/i18n/batch_translate.py build → import/i18n/recipes.&lt;언어&gt;.json.gz)을 recipe_texts 에 넣는다.
 * 2026-12-09 사용자 요청: "선택이 가능한 언어로 모두 번역해서 저장 — 언어를 고르면 그 언어로 나오게".
 * - 번역한 원문 해시(h)가 지금 레시피의 sourceHash 와 같고, 재료·단계·팁 수가 맞는 것만 넣는다.
 * - 이미 같은 원문으로 넣은 것은 건너뛴다(시작할 때마다 바뀐 것만). 공개 레시피 가져오기(@Order 50) 다음에 돈다.
 */
@Component
@ConditionalOnProperty(name = "sotdam.import.public-recipes", havingValue = "true")
public class PretranslatedTextImporter {
    private static final Logger log = LoggerFactory.getLogger(PretranslatedTextImporter.class);
    private static final int BATCH = 400;

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Ing(String name, String note) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Pre(String h, String title, String summary, List<Ing> ingredients, List<String> steps, List<String> tips) {}

    /** 레시피 쪽 비교 값 */
    private record Target(long id, String hash, List<String> koNotes, int steps, int tips) {}

    private final EntityManager em;
    private final TransactionTemplate tx;
    private final ResourceLoader resources;
    private final RecipeTitles titles;

    public PretranslatedTextImporter(EntityManager em, TransactionTemplate tx, ResourceLoader resources, RecipeTitles titles) {
        this.em = em;
        this.tx = tx;
        this.resources = resources;
        this.titles = titles;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Order(60)
    public void onReady() {
        try {
            run();
        } catch (RuntimeException e) {
            log.warn("미리 번역한 레시피 글 넣기 건너뜀: {}", e.toString());
        }
    }

    public synchronized void run() {
        Map<String, Target> targets = null;
        for (String lang : RecipeTextService.LANGS.keySet()) {
            if ("ko".equals(lang)) continue;
            Resource res = resources.getResource("classpath:import/i18n/recipes." + lang + ".json.gz");
            if (!res.exists()) continue;
            Map<String, Pre> data;
            try (InputStream in = new GZIPInputStream(res.getInputStream())) {
                data = Json.MAPPER.readValue(in, new TypeReference<Map<String, Pre>>() {});
            } catch (IOException e) {
                log.warn("미리 번역 파일을 읽지 못함 {}: {}", res, e.toString());
                continue;
            }
            if (targets == null) targets = loadTargets();
            int[] n = load(lang, data, targets);
            titles.invalidate(lang);
            if (n[0] + n[1] > 0 || n[3] > 0)
                log.info("미리 번역한 레시피 글 {}: 새로 {} · 고침 {} · 그대로 {} · 안 맞아 뺌 {}", lang, n[0], n[1], n[2], n[3]);
        }
    }

    private Map<String, Target> loadTargets() {
        Map<String, Target> out = new HashMap<>();
        tx.executeWithoutResult(s -> {
            List<Recipe> list = em.createQuery("select r from Recipe r where r.sourceOriginalId is not null", Recipe.class).getResultList();
            for (Recipe r : list) {
                List<String> notes = new ArrayList<>();
                r.getIngredients().forEach(i -> notes.add(i.note()));
                out.put(r.getSourceOriginalId(), new Target(r.getId(), r.getSourceHash(), notes, r.getSteps().size(),
                        r.getTips() == null ? 0 : r.getTips().size()));
            }
            em.clear();
        });
        return out;
    }

    /** [새로, 고침, 그대로, 안 맞음] */
    private int[] load(String lang, Map<String, Pre> data, Map<String, Target> targets) {
        Map<Long, Object[]> have = new HashMap<>();
        tx.executeWithoutResult(s -> {
            for (Object[] row : em.createQuery("select t.id, t.recipeId, t.sourceHash from RecipeText t where t.lang = :lang", Object[].class)
                    .setParameter("lang", lang).getResultList()) have.put(((Number) row[1]).longValue(), row);
        });
        int[] n = new int[4];
        List<Map.Entry<Target, Pre>> todo = new ArrayList<>();
        for (var e : data.entrySet()) {
            Target t = targets.get(e.getKey());
            Pre p = e.getValue();
            if (t == null || p == null || p.h() == null || !p.h().equals(t.hash())) continue;
            if (p.steps() == null || p.steps().size() != t.steps() || p.ingredients() == null || p.ingredients().size() != t.koNotes().size()
                    || (p.tips() == null ? 0 : p.tips().size()) != t.tips()) {
                n[3]++;
                continue;
            }
            Object[] ex = have.get(t.id());
            if (ex != null && p.h().equals(ex[2])) {
                n[2]++;
                continue;
            }
            todo.add(Map.entry(t, p));
        }
        for (int from = 0; from < todo.size(); from += BATCH) {
            List<Map.Entry<Target, Pre>> chunk = todo.subList(from, Math.min(from + BATCH, todo.size()));
            tx.executeWithoutResult(s -> {
                for (var e : chunk) {
                    Target t = e.getKey();
                    Pre p = e.getValue();
                    Object[] ex = have.get(t.id());
                    RecipeText row = ex == null ? new RecipeText() : em.find(RecipeText.class, ((Number) ex[0]).longValue());
                    if (row == null) row = new RecipeText();
                    boolean fresh = row.getId() == null;
                    row.setRecipeId(t.id());
                    row.setLang(lang);
                    row.setContentHash("PRE:" + p.h());
                    row.setSourceHash(p.h());
                    row.setTitle(cut(p.title(), 300));
                    row.setBodyJson(Json.write(body(lang, p, t)));
                    row.setCreatedAt(Instant.now());
                    if (fresh) em.persist(row);
                    n[fresh ? 0 : 1]++;
                }
                em.flush();
                em.clear();
            });
        }
        return n;
    }

    private static RecipeTextService.Text body(String lang, Pre p, Target t) {
        List<RecipeTextService.StepText> steps = p.steps().stream().map(x -> new RecipeTextService.StepText(x, List.of(), null)).toList();
        List<RecipeTextService.IngredientText> ings = new ArrayList<>();
        for (int i = 0; i < p.ingredients().size(); i++) {
            Ing g = p.ingredients().get(i);
            String koNote = t.koNotes().get(i);
            // 한국어에 메모가 없으면 번역 메모도 두지 않는다(화면이 빈 메모 칸을 그리지 않게)
            ings.add(new RecipeTextService.IngredientText(g.name(), koNote == null || koNote.isBlank() ? koNote : blankToNull(g.note())));
        }
        return new RecipeTextService.Text(lang, "AI", p.title(), steps, p.summary(), ings, p.tips() == null ? List.of() : p.tips(), null);
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s; }

    private static String cut(String s, int n) { return s == null ? null : s.length() > n ? s.substring(0, n) : s; }
}
