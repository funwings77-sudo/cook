package com.sotdam.api.play;

import com.sotdam.api.common.Json;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** 문제에 나오는 재료 · 요리 이름 · 이야기의 다른 언어 글(play/words.json). 없는 낱말은 한국어 그대로 둔다 */
@Component
public class PuzzleWords {
    private final Map<String, JsonNode> byLang = new HashMap<>();
    private final Map<String, String> original = new HashMap<>();

    public PuzzleWords() throws Exception {
        for (JsonNode x : Json.MAPPER.readTree(new ClassPathResource("play/daily-pot.json").getContentAsString(StandardCharsets.UTF_8))) original.put(x.get("code").asText(), x.get("story").asText());
        JsonNode all = Json.MAPPER.readTree(new ClassPathResource("play/words.json").getContentAsString(StandardCharsets.UTF_8));
        for (String l : List.of("en", "ja", "zh", "zh-Hant", "es", "fr", "de", "it", "pt", "ru", "tr", "th", "hi", "fil")) if (all.has(l)) byLang.put(l, all.get(l));
    }

    private static String get(JsonNode w, String part, String key, String otherwise) {
        JsonNode v = w == null ? null : w.get(part).get(key);
        return v == null ? otherwise : v.asText();
    }

    /** 화면에 이미 보이는 재료와 보기만 옮긴다(아직 안 연 재료는 넣지 않는다). 한국어면 null */
    Map<String, String> visible(String lang, List<String> clues, List<String> options) {
        JsonNode w = byLang.get(lang);
        if (w == null) return null;
        Map<String, String> out = new LinkedHashMap<>();
        clues.forEach(c -> out.put(c, get(w, "clues", c, c)));
        options.forEach(o -> out.put(o, get(w, "dishes", o, o)));
        return out;
    }

    String dish(String lang, String name) { return get(byLang.get(lang), "dishes", name, name); }

    /** 콘솔에서 이야기를 고쳤으면 옛 번역이 맞지 않으므로 쓰지 않는다 */
    String story(String lang, Puzzle z) { return z.getStory().equals(original.get(z.getCode())) ? get(byLang.get(lang), "stories", z.getCode(), z.getStory()) : z.getStory(); }
}
