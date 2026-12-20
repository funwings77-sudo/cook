package com.sotdam.api.ai;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Locale;
import java.util.Map;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * AI 답의 언어. 앱·웹이 보내는 Accept-Language(화면 언어)의 첫 번째 말을 쓴다.
 * 없거나 모르는 말이면 한국어(지금까지와 같음). 이름표는 RecipeTextService.LANGS와 같다.
 */
public final class AiLang {
    private AiLang() {}

    static final Map<String, String> NAMES = Map.ofEntries(Map.entry("ko", "Korean"), Map.entry("en", "English"), Map.entry("ja", "Japanese"),
            Map.entry("zh", "Simplified Chinese"), Map.entry("es", "Spanish"), Map.entry("fr", "French"), Map.entry("it", "Italian"),
            Map.entry("de", "German"), Map.entry("pt", "Brazilian Portuguese"), Map.entry("ru", "Russian"), Map.entry("tr", "Turkish"), Map.entry("th", "Thai"),
            Map.entry("zh-Hant", "Traditional Chinese (Taiwan)"), Map.entry("hi", "Hindi"), Map.entry("fil", "Filipino"));

    private static final Map<String, String> IDEA_TITLE = Map.ofEntries(Map.entry("ko", "오늘의 아이디어"), Map.entry("en", "Today's idea"),
            Map.entry("ja", "今日のアイデア"), Map.entry("zh", "今日创意"), Map.entry("es", "La idea de hoy"), Map.entry("fr", "L'idée du jour"),
            Map.entry("it", "L'idea di oggi"), Map.entry("de", "Idee des Tages"), Map.entry("pt", "A ideia de hoje"), Map.entry("ru", "Идея дня"),
            Map.entry("tr", "Günün fikri"), Map.entry("th", "ไอเดียวันนี้"), Map.entry("zh-Hant", "今日靈感"), Map.entry("hi", "आज का आइडिया"),
            Map.entry("fil", "Ideya ngayong araw"));

    /** "en-US,en;q=0.9" → "en". 모르면 "ko". 중국어 번체(zh-Hant·zh-TW·zh-HK·zh-MO) → "zh-Hant", tl → "fil" */
    static String parse(String header) {
        if (header == null || header.isBlank()) return "ko";
        for (String part : header.split(",")) {
            String l = ofTag(part.split(";")[0]);
            if (l != null) return l;
        }
        return "ko";
    }

    /** 언어 태그 하나 → 화면 언어 코드(모르면 null) */
    public static String ofTag(String tag) {
        if (tag == null) return null;
        String[] p = tag.trim().toLowerCase(Locale.ROOT).split("[-_]");
        String base = p[0];
        if ("zh".equals(base)) {
            for (String x : p) if (x.equals("hant") || x.equals("tw") || x.equals("hk") || x.equals("mo")) return "zh-Hant";
            return "zh";
        }
        if ("tl".equals(base)) return "fil";
        return NAMES.containsKey(base) ? base : null;
    }

    /** 지금 요청의 화면 언어(밖에서 쓰는 이름) */
    public static String requestLang() { return current(); }

    /** 지금 요청의 화면 언어(요청 밖이면 한국어) */
    static String current() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a) {
            HttpServletRequest req = a.getRequest();
            return parse(req.getHeader("Accept-Language"));
        }
        return "ko";
    }

    /** 시스템 프롬프트 끝에 붙이는 말 */
    public static String instruction(String lang) {
        String name = NAMES.getOrDefault(lang, "Korean");
        return "\nIMPORTANT: Write every human-readable text field of your answer in " + name + "."
                + ("ko".equals(lang) ? "" : " Do not answer in Korean unless the language above is Korean.");
    }

    static String ideaTitle(String lang) { return IDEA_TITLE.getOrDefault(lang, IDEA_TITLE.get("ko")); }
}
