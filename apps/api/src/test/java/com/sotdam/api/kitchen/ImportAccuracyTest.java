package com.sotdam.api.kitchen;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * 글 가져오기(규칙)의 정확도를 잰다.
 *  1) 직접 쓴 까다로운 글(import-corpus/texts.json) — 모두 맞아야 한다
 *  2) 솥담의 한국 공개 레시피를 다섯 가지 모양의 글로 바꿔 다시 읽는다 — 정답을 아는 실제 재료 · 분량 · 순서
 */
class ImportAccuracyTest {
    final RecipeImporter importer = new RecipeImporter();

    static JsonNode json(String path) throws Exception {
        try (InputStream in = ImportAccuracyTest.class.getResourceAsStream(path)) { return Json.MAPPER.readTree(in.readAllBytes()); }
    }

    static String sq(String s) { return s == null ? "" : s.replaceAll("\\s+", " ").trim(); }

    @Test
    void 까다로운_글을_빠짐없이_읽는다() throws Exception {
        List<String> wrong = new ArrayList<>();
        JsonNode all = json("/import-corpus/texts.json");
        for (JsonNode c : all) {
            RecipeImporter.Draft d = importer.fromText(c.get("text").asText()).draft();
            String got = d.title() + " | " + d.ingredients().stream().map(i -> i.name() + "=" + sq(i.household())).toList()
                    + " | " + d.steps().stream().map(RecipeImporter.DraftStep::text).toList();
            List<String> ings = new ArrayList<>(), steps = new ArrayList<>();
            for (JsonNode i : c.get("ingredients")) ings.add(i.get(0).asText() + "=" + i.get(1).asText());
            for (JsonNode s : c.get("steps")) steps.add(s.asText());
            String want = c.get("title").asText() + " | " + ings + " | " + steps;
            boolean ok = got.equals(want) && (c.get("servings").isNull() || Integer.valueOf(c.get("servings").asInt()).equals(d.servings()))
                    && (c.get("minutes").isNull() || Integer.valueOf(c.get("minutes").asInt()).equals(d.minutes()));
            if (!ok) wrong.add("✗ " + c.get("name").asText() + "\n   바람: " + want + "\n   읽음: " + got + " (" + d.servings() + "인분 " + d.minutes() + "분)");
        }
        System.out.println("[까다로운 글] " + (all.size() - wrong.size()) + "/" + all.size() + "\n" + String.join("\n", wrong));
        assertThat(wrong).isEmpty();
    }

    record Ing(String name, String amount, String note) {}
    record Src(String title, int servings, List<Ing> ings, List<String> steps) {}

    static List<Src> sources(boolean korean) throws Exception {
        JsonNode root = json("/import/public-recipes.json");
        JsonNode list = root.isArray() ? root : root.get("recipes");
        List<Src> out = new ArrayList<>();
        int n = 0;
        for (JsonNode r : list) {
            if (korean != "KR".equals(r.path("country").asText())) continue;
            if (!korean && n++ % 3 != Integer.getInteger("sotdam.import.part", 1)) continue; // 0: 고칠 때 본 것 · 1, 2: 보지 않은 것
            List<Ing> ings = new ArrayList<>();
            for (JsonNode i : r.get("ingredients")) ings.add(new Ing(sq(i.path("name").asText("")), sq(i.path("amount").asText("")), i.path("note").isNull() ? "" : sq(i.path("note").asText(""))));
            List<String> steps = new ArrayList<>();
            for (JsonNode s : r.get("steps")) steps.add(sq(s.path("text").asText("")));
            if (!ings.isEmpty() && !steps.isEmpty()) out.add(new Src(sq(r.get("title").asText()), r.path("servings").asInt(2), ings, steps));
        }
        return out;
    }

    static String render(Src s, int shape) {
        StringBuilder b = new StringBuilder();
        String sep = shape == 1 ? ", " : shape == 3 ? " / " : "\n";
        String items = s.ings().stream().map(i -> switch (shape) {
            case 2 -> "- " + i.name() + " : " + i.amount();
            default -> i.name() + " " + i.amount();
        }).collect(Collectors.joining(sep));
        String num = switch (shape) { case 1 -> "%d) "; case 2 -> "STEP %d. "; case 0, 4 -> "%d. "; default -> ""; };
        b.append(shape == 2 ? "🍳 " + s.title() + " 🍳" : s.title()).append("\n\n");
        switch (shape) {
            case 0 -> b.append("재료 (").append(s.servings()).append("인분)\n");
            case 1 -> b.append("재료: ");
            case 2 -> b.append("✔️ 재료 ").append(s.servings()).append("인분\n");
            case 3 -> b.append("[재료]\n");
            default -> {}
        }
        b.append(items).append("\n\n");
        switch (shape) {
            case 0 -> b.append("만드는 법\n");
            case 1 -> b.append("<조리 순서>\n");
            case 2 -> b.append("📌 만드는 방법\n");
            case 3 -> b.append("[만드는 법]\n");
            default -> {}
        }
        for (int i = 0; i < s.steps().size(); i++) b.append(num.isEmpty() ? "" : num.formatted(i + 1)).append(s.steps().get(i)).append("\n");
        return b.toString();
    }

    @Test
    void 실제_레시피를_글로_바꿔_다시_읽는다() throws Exception {
        for (boolean korean : new boolean[]{true, false}) assertThat(measure(sources(korean), korean ? "한국" : "외국")).as("가장 낮은 모양의 재료 · 순서 정확도").isGreaterThan(0.97);
    }

    double measure(List<Src> src, String label) {
        String[] names = {"줄마다 · 1.", "쉼표 · 1)", "유튜브 설명란 · STEP", "빗금 · 번호 없음", "머리말 없음"};
        double worst = 1;
        for (int shape = 0; shape < names.length; shape++) {
            int ing = 0, ingOk = 0, nameOk = 0, step = 0, stepOk = 0, title = 0, extra = 0, whole = 0;
            List<String> bad = new ArrayList<>();
            for (Src s : src) {
                RecipeImporter.Draft d = importer.fromText(render(s, shape)).draft();
                List<String> gotI = new ArrayList<>(d.ingredients().stream().map(i -> i.name().replace(" ", "") + "=" + sq(i.household()).replace(" ", "")).toList());
                List<String> gotN = new ArrayList<>(d.ingredients().stream().map(i -> i.name().replace(" ", "")).toList());
                int okBefore = ingOk, sBefore = stepOk;
                for (Ing i : s.ings()) {
                    ing++;
                    String n = i.name().replaceAll("\\([^)]*\\)", "").replace(" ", "");
                    if (gotN.remove(n)) nameOk++;
                    if (gotI.remove(n + "=" + i.amount().replace(" ", ""))) ingOk++;
                    else if (bad.size() < 400) bad.add(i.name() + " > " + i.amount() + "   읽음: " + d.ingredients().stream().filter(g -> g.name().contains(i.name().substring(0, Math.min(2, i.name().length()))) || i.name().contains(g.name())).map(g -> g.name() + "=" + g.household()).toList() + " 재료 " + d.ingredients().size() + "/" + s.ings().size());
                }
                if (Boolean.getBoolean("sotdam.import.show") && d.ingredients().size() < s.ings().size() * 0.7)
                    System.out.println("     끊김 " + s.title() + ": " + s.ings().get(Math.min(s.ings().size() - 1, d.ingredients().size())) + " 첫 순서=" + (d.steps().isEmpty() ? "" : d.steps().get(0).text()));
                extra += gotN.size();
                List<String> gotS = new ArrayList<>(d.steps().stream().map(x -> sq(x.text())).toList());
                for (String x : s.steps()) { step++; if (gotS.remove(x)) stepOk++; else if (bad.size() < 400) bad.add("순서: " + x); }
                if (d.title().equals(s.title())) title++; else if (bad.size() < 400) bad.add("제목: " + s.title() + " > " + d.title());
                if (ingOk - okBefore == s.ings().size() && stepOk - sBefore == s.steps().size() && d.ingredients().size() == s.ings().size() && d.steps().size() == s.steps().size()) whole++;
            }
            double wi = 100.0 * ingOk / ing, ws = 100.0 * stepOk / step;
            System.out.printf("[" + label + " %s] 레시피 %d · 재료+분량 %.1f%% · 재료 이름 %.1f%% · 지어낸 재료 %d · 순서 %.1f%% · 제목 %.1f%% · 통째로 맞음 %.1f%%%n",
                    names[shape], src.size(), wi, 100.0 * nameOk / ing, extra, ws, 100.0 * title / src.size(), 100.0 * whole / src.size());
            if (Boolean.getBoolean("sotdam.import.show")) { java.util.Collections.shuffle(bad, new java.util.Random(3)); bad.stream().limit(25).forEach(x -> System.out.println("     " + x)); }
            worst = Math.min(worst, Math.min(wi, ws) / 100);
        }
        return worst;
    }
}
