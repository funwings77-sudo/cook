package com.sotdam.api.recipe;

import com.sotdam.api.ai.AiLang;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * 목록 카드의 레시피 제목을 화면 언어(Accept-Language)로. recipe_texts 의 번역 제목을 언어마다 한 번 읽어 메모리에 둔다
 * (공개 레시피 7천여 개 × 언어 — 짧은 글이라 가볍다). 번역이 없으면 한국어 제목 그대로.
 */
@Component
public class RecipeTitles {
    private final RecipeText.Repo texts;
    private final Map<String, Map<Long, String>> cache = new ConcurrentHashMap<>();

    public RecipeTitles(RecipeText.Repo texts) { this.texts = texts; }

    /** 지금 요청 언어의 제목(한국어거나 번역이 없으면 fallback) */
    public String title(long recipeId, String fallback) {
        String lang = AiLang.requestLang();
        if ("ko".equals(lang)) return fallback;
        String t = cache.computeIfAbsent(lang, this::load).get(recipeId);
        return t == null || t.isBlank() ? fallback : t;
    }

    private Map<Long, String> load(String lang) {
        Map<Long, String> m = new HashMap<>();
        for (Object[] r : texts.titles(lang)) m.put(((Number) r[0]).longValue(), (String) r[1]);
        return m;
    }

    /** 한 언어의 번역 제목 전부(id → 제목). 한국어면 빈 표 — 찾기가 화면 언어 제목으로도 맞추는 데 쓴다 */
    public Map<Long, String> all(String lang) {
        if (lang == null || "ko".equals(lang)) return Map.of();
        return cache.computeIfAbsent(lang, this::load);
    }

    /** 새 번역을 저장했을 때 */
    public void put(long recipeId, String lang, String title) {
        Map<Long, String> m = cache.get(lang);
        if (m != null && title != null) {
            Map<Long, String> next = new HashMap<>(m);
            next.put(recipeId, title);
            cache.put(lang, next);
        }
    }

    /** 미리 번역을 넣은 뒤 */
    public void invalidate(String lang) { cache.remove(lang); }
}
