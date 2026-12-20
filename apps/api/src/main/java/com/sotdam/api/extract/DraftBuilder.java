package com.sotdam.api.extract;

import com.sotdam.api.kitchen.RecipeImporter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import tools.jackson.databind.JsonNode;

/**
 * AI 가 돌려준 레시피 JSON → 초안(Draft) + 재료·단계별 근거. 값은 모두 다시 검사한다(길이 · 개수 · 숫자 범위 · 근거 이름).
 * 같은 재료가 두 번 나오면 하나로 합친다(분량은 '+'로 이어 붙이고, 더 믿을 만한 근거를 남긴다).
 */
public final class DraftBuilder {
    private DraftBuilder() {}

    private static final Set<String> CATEGORIES = Set.of("COOKING", "BAKING", "FERMENTATION");
    static final Set<String> HEATS = Set.of("NONE", "LOW", "MEDIUM_LOW", "MEDIUM", "MEDIUM_HIGH", "HIGH");

    public record Built(RecipeImporter.Draft draft, List<ExtractDtos.IngredientMeta> ingredients, List<ExtractDtos.StepMeta> steps,
                        List<String> tips, int modelConfidence) {
        public long count(String evidence) { return ingredients.stream().filter(i -> evidence.equals(i.evidence())).count(); }
    }

    /** 근거 이름 정리: 이 입력에서 나올 수 없는 값 · 모르는 값은 추정 */
    static String evidence(String raw, Set<String> allowed) {
        String e = raw == null ? "" : raw.trim().toUpperCase(java.util.Locale.ROOT);
        return allowed.contains(e) ? e : "ESTIMATED";
    }

    /** 근거의 믿을 만한 순서(작을수록 믿을 만함) */
    static int rank(String evidence) {
        int i = ExtractDtos.EVIDENCE.indexOf(evidence);
        return i < 0 ? 9 : i;
    }

    static String cut(String s, int max) {
        if (s == null) return "";
        String t = s.strip();
        return t.length() > max ? t.substring(0, max) : t;
    }

    /** 재료 이름 비교용: 공백 · 괄호 설명 빼고 소문자 */
    static String key(String name) {
        return name.replaceAll("\\(.*?\\)", "").replaceAll("\\s+", "").toLowerCase(java.util.Locale.ROOT);
    }

    /**
     * @param videoSeconds 영상 길이(초). 사진이면 0 — 시각 값은 버린다
     * @param written      글을 옮겨 적은 레시피(분량이 없으면 비워 둔다. 추정 재료만 '적당량')
     */
    public static Built build(JsonNode n, String fallbackTitle, int videoSeconds, boolean written, Set<String> allowed) {
        boolean video = videoSeconds > 0;
        String title = cut(n.path("title").asText(""), 160);
        if (title.isBlank()) title = fallbackTitle;
        String summary = cut(n.path("summary").asText(""), 200);

        record Row(String name, String amount, Double grams, String note, String evidence, Integer at) {}
        Map<String, Row> rows = new LinkedHashMap<>();
        for (JsonNode i : n.path("ingredients")) {
            String name = cut(i.path("name").asText(""), 80);
            if (name.isBlank() || rows.size() >= 100) continue;
            String ev = evidence(i.path("evidence").asText(""), allowed);
            String amount = cut(i.path("amount").asText(""), 100);
            if (amount.isBlank() && !written) amount = "적당량";
            // 글 레시피: AI 가 스스로 '추정'이라 한 재료만 채운다(근거 값이 틀려 추정으로 바뀐 재료는 원문대로 비워 둔다)
            if (amount.isBlank() && written && "ESTIMATED".equalsIgnoreCase(i.path("evidence").asText("").trim())) amount = "적당량";
            double g = i.path("grams").asDouble(0);
            Double grams = g > 0 && g < 100_000 ? Math.round(g * 10) / 10.0 : null;
            if (grams == null && !amount.isBlank()) {
                RecipeImporter.DraftIngredient parsed = RecipeImporter.parseIngredient(name + " " + amount);
                if (parsed != null && parsed.grams() != null) grams = parsed.grams();
            }
            String prep = cut(i.path("prep").asText(""), 80), rawNote = cut(i.path("note").asText(""), 200);
            String note = cut(prep.isBlank() ? rawNote : rawNote.isBlank() || rawNote.equals(prep) ? prep : prep + " · " + rawNote, 200);
            Integer at = video ? second(i.path("atSecond").asInt(-1), videoSeconds) : null;
            String k = key(name);
            Row prev = rows.get(k);
            if (prev == null) {
                rows.put(k, new Row(name, amount, grams, note, ev, at));
            } else {
                String amt = prev.amount().equals(amount) || amount.isBlank() || "적당량".equals(amount) ? prev.amount()
                        : prev.amount().isBlank() || "적당량".equals(prev.amount()) ? amount : cut(prev.amount() + " + " + amount, 100);
                Double gs = prev.grams() != null && grams != null ? Double.valueOf(prev.grams() + grams) : prev.grams() != null ? prev.grams() : grams;
                String nt = prev.note().isBlank() ? note : note.isBlank() || prev.note().equals(note) ? prev.note() : cut(prev.note() + " · " + note, 200);
                String e = rank(ev) < rank(prev.evidence()) ? ev : prev.evidence();
                Integer a = prev.at() == null ? at : at == null ? prev.at() : Integer.valueOf(Math.min(prev.at(), at));
                rows.put(k, new Row(prev.name(), amt, gs, nt, e, a));
            }
        }
        List<RecipeImporter.DraftIngredient> ings = new ArrayList<>();
        List<ExtractDtos.IngredientMeta> imeta = new ArrayList<>();
        for (Row r : rows.values()) {
            ings.add(new RecipeImporter.DraftIngredient(r.name(), r.amount(), r.grams(), r.note().isBlank() ? null : r.note()));
            imeta.add(new ExtractDtos.IngredientMeta(r.name(), r.evidence(), r.at(), null, null));
        }

        List<RecipeImporter.DraftStep> steps = new ArrayList<>();
        List<ExtractDtos.StepMeta> smeta = new ArrayList<>();
        for (JsonNode s : n.path("steps")) {
            String text = cut(s.path("text").asText(""), 1000);
            if (text.isBlank() || steps.size() >= 100) continue;
            int t = s.path("timerSeconds").asInt(0);
            Integer timer = t > 0 && t <= 7 * 86400 ? Integer.valueOf(t) : RecipeImporter.timerOf(text);
            int order = steps.size() + 1;
            steps.add(new RecipeImporter.DraftStep(order, text, timer));
            String heat = s.path("heat").asText("");
            String cue = cut(s.path("cue").asText(""), 160);
            smeta.add(new ExtractDtos.StepMeta(order, evidence(s.path("evidence").asText(""), allowed),
                    video ? second(s.path("startSecond").asInt(-1), videoSeconds) : null,
                    HEATS.contains(heat) && !"NONE".equals(heat) ? heat : null, cue.isBlank() ? null : cue));
        }
        // 영상 단계는 시각 순서가 거꾸로면 시각을 믿지 않는다(받아 적기 오류)
        if (video) smeta = monotonic(smeta);

        List<String> tips = new ArrayList<>();
        for (JsonNode t : n.path("tips")) { String x = cut(t.asText(""), 200); if (!x.isBlank() && tips.size() < 6) tips.add(x); }

        int servings = n.path("servings").asInt(0), minutes = n.path("minutes").asInt(0);
        String cat = n.path("category").asText("");
        String category = CATEGORIES.contains(cat) ? cat : RecipeImporter.guessCategory(title, ings);
        RecipeImporter.Draft draft = new RecipeImporter.Draft(title, summary.isBlank() ? null : summary,
                servings > 0 && servings <= 50 ? servings : null, minutes > 0 && minutes < 10_000 ? minutes : null,
                category, null, null, ings, steps, null, null);
        int conf = Math.max(0, Math.min(100, n.path("confidence").asInt(50)));
        return new Built(draft, imeta, smeta, tips, conf);
    }

    /** 조리 방식(정밀 정리 결과 · 없으면 null) */
    public static ExtractDtos.Method method(JsonNode n) {
        JsonNode m = n.path("method");
        if (m.isMissingNode() || m.isNull()) return null;
        String style = cut(m.path("style").asText(""), 160);
        if (style.isBlank()) return null;
        return new ExtractDtos.Method(style, list(m.path("techniques"), 8, 80), cut(m.path("heatProfile").asText(""), 200),
                list(m.path("keyPoints"), 6, 160), list(m.path("equipment"), 8, 40));
    }

    static List<String> list(JsonNode arr, int max, int len) {
        List<String> out = new ArrayList<>();
        for (JsonNode x : arr) { String v = cut(x.asText(""), len); if (!v.isBlank() && out.size() < max && !out.contains(v)) out.add(v); }
        return out;
    }

    /**
     * 정밀 정리는 근거를 올려 주지 못한다: 1차에 있던 재료는 1차 근거를 그대로, 새로 생긴 재료는 '추정'.
     */
    public static Built keepEvidence(Built refined, Built first) {
        Map<String, String> ev = new LinkedHashMap<>();
        Map<String, Integer> at = new LinkedHashMap<>();
        for (ExtractDtos.IngredientMeta m : first.ingredients()) { ev.put(key(m.name()), m.evidence()); at.put(key(m.name()), m.atSecond()); }
        List<ExtractDtos.IngredientMeta> fixed = new ArrayList<>();
        for (ExtractDtos.IngredientMeta m : refined.ingredients()) {
            String k = key(m.name());
            String e = ev.getOrDefault(k, "ESTIMATED");
            Integer a = m.atSecond() != null ? m.atSecond() : at.get(k);
            fixed.add(new ExtractDtos.IngredientMeta(m.name(), e, a, m.matchedSlug(), m.matchedName()));
        }
        return new Built(refined.draft(), fixed, refined.steps(), refined.tips().isEmpty() ? first.tips() : refined.tips(),
                Math.min(refined.modelConfidence(), first.modelConfidence() + 10));
    }

    private static Integer second(int s, int videoSeconds) {
        return s >= 0 && s <= videoSeconds + 1 ? Integer.valueOf(s) : null;
    }

    static List<ExtractDtos.StepMeta> monotonic(List<ExtractDtos.StepMeta> in) {
        List<ExtractDtos.StepMeta> out = new ArrayList<>();
        int last = -1;
        for (ExtractDtos.StepMeta m : in) {
            Integer s = m.startSecond();
            if (s != null && s + 5 < last) s = null; // 5초 넘게 거꾸로 가면 버린다
            if (s != null) last = Math.max(last, s);
            out.add(m.withSecond(s));
        }
        return out;
    }

    /**
     * 전체 확신도: AI 자기 평가와 '근거가 있는 재료 비율'을 섞는다. 추정 재료가 많을수록 내려간다.
     * kindConfidence: 요리 이름 1순위 후보의 확신도(사진 · 모르면 -1)
     */
    public static int confidence(Built b, int kindConfidence) {
        int total = b.ingredients().size();
        double grounded = total == 0 ? 0 : (double) (total - b.count("ESTIMATED")) / total;
        double c = 0.5 * b.modelConfidence() + 0.5 * (grounded * 100);
        if (kindConfidence >= 0) c = Math.min(c, 0.4 * c + 0.6 * kindConfidence + 10);
        if (b.draft().steps().isEmpty() || total == 0) c = Math.min(c, 20);
        return (int) Math.round(Math.max(0, Math.min(100, c)));
    }
}
