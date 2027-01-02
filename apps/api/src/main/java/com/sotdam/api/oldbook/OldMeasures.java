package com.sotdam.api.oldbook;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 옛 계량 → 오늘의 계량. 원문에 적힌 양만 정해진 환산값으로 곱한다 — 적혀 있지 않은 양은 만들지 않고, 읽지 못한 글은 건너뛴다.
 * 찻잔처럼 책마다 다른 그릇은 번역 때 쓴 어림값(150ml)을 그대로 쓰고, '작은 찻잔'처럼 크기를 알 수 없으면 뺀다.
 */
final class OldMeasures {
    private OldMeasures() {}

    /** what = 재료 이름(재료 줄에서 찾았을 때만) · old = 원문 글 그대로 · now = 오늘의 양 · unit = 단위 설명 열쇠 */
    record Pair(String what, String old, String now, String unit) {}
    record Line(String name, String amount, String note) {}
    private record Unit(String key, Pattern p, double size, boolean liquid) {}

    static final int MAX = 14;
    private static final int F = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.UNICODE_CHARACTER_CLASS;
    private static final Map<Character, Double> FRAC = Map.of('½', .5, '¼', .25, '¾', .75, '⅓', 1 / 3.0, '⅔', 2 / 3.0, '⅛', .125);
    private static final String DIGITS = "\\d+/\\d+|\\d+\\s?[½¼¾⅓⅔⅛]|\\d+(?:[.,]\\d+)?|[½¼¾⅓⅔⅛]";

    private static Unit u(String key, String re, double size, boolean liquid) { return new Unit(key, Pattern.compile(re, F), size, liquid); }

    private static final Map<String, Double> EN = words("three[- ]quarters .75 three[- ]fourths? .75 (?:an?|one)[- ]quarter .25 one[- ]half .5 (?:an?|one)[- ]and[- ]an?[- ]half 1.5 half .5 quarter .25 "
            + "one 1 two 2 three 3 four 4 five 5 six 6 seven 7 eight 8 nine 9 ten 10 twelve 12 an? 1");
    private static final Map<String, Double> PL = words("trzy[- ]ćwierci .75 półtor(?:a|ej) 1.5 pół .5 ćwierć .25 jed(?:en|na|ną|nej|nego) 1 dwa 2 dwie 2 trzy 3 cztery 4 pięć 5 sześć 6 osiem 8 dziesięć 10");
    private static final Map<String, Double> RU = words("три[- ]четверти .75 двѣ[- ]трети .6667 полтор[аы] 1.5 полутора 1.5 треть .3333 трети .3333 четверть .25 пол(?:ъ|овин[ау])? .5 "
            + "од(?:инъ?|ного|нимъ?|ну|на) 1 два 2 двѣ 2 двумя 2 двухъ? 2 три 3 тремя 3 тр[её]хъ? 3 четыре 4 пять 5 шесть 6 восемь 8 десять 10");
    private static final Map<String, Double> HU = words("háromnegyed .75 másfél 1.5 negyed .25 fél .5 egy 1 két 2 kettő 2 három 3 négy 4 öt 5 hat 6 hét 7 nyolcz? 8 kilencz? 9 tizenkét 12 tizenöt 15 t[ií]z 10 h[uú]sz 20 harmincz? 30 negyven 40 ötven 50");

    private static final List<Unit> COMMON = List.of(u("pound", "(?:pounds?|lbs?\\b\\.?)", 453.6, false), u("ounce", "(?:ounces?|oz\\b\\.?)", 28.35, false), u("drachm", "(?:drachms?|drams?)", 1.772, false));
    private static final List<Unit> UK = with(COMMON, u("uk_pint", "pints?", 568.3, true), u("uk_quart", "quarts?", 1136.5, true), u("teacup", "teacup(?:ful|s|fuls)?", 150, true));
    private static final List<Unit> US = with(COMMON, u("us_pint", "pints?", 473.2, true), u("us_quart", "quarts?", 946.4, true));
    private static final List<Unit> PL_U = List.of(u("pl_funt", "funt(?:y|a|ów|em|u)?", 400, false), u("pl_lut", "łut(?:y|a|ów|em)?", 12.5, false), u("pl_garniec", "garn(?:iec|ca|ce|cy|cem)", 4000, true),
            u("pl_kwaterka", "kwater(?:ka|ki|kę|ek|ką)", 250, true), u("pl_kwarta", "kwart(?:a|y|ę|ą)?", 1000, true), u("pl_szklanka", "szklan(?:ka|ki|kę|ek|ką)", 250, true));
    private static final List<Unit> RU_U = List.of(u("ru_funt", "фунт(?:ъ|а|овъ|ов|у|омъ)?", 409.5, false), u("ru_zolotnik", "золотник(?:ъ|а|овъ|ов|омъ)?", 4.266, false));
    private static final List<Unit> HU_U = List.of(u("hu_deka", "deka(?:nyi)?", 10, false));

    private static Map<String, Double> words(String s) {
        Map<String, Double> m = new LinkedHashMap<>();
        Matcher x = Pattern.compile("(\\S*(?:\\[- ]\\S*)*) (\\d*\\.?\\d+)(?: |$)").matcher(s);
        while (x.find()) m.put(x.group(1), Double.parseDouble(x.group(2)));
        return m;
    }
    private static List<Unit> with(List<Unit> a, Unit... b) { List<Unit> l = new ArrayList<>(a); l.addAll(List.of(b)); return List.copyOf(l); }

    /** sys: UK · US · PL · RU · HU(없으면 빈 목록) */
    static List<Pair> read(String sys, List<Line> lines, List<String> ingredients, List<String> steps) {
        if (sys == null) return List.of();
        List<Pair> first = read(sys, lines, ingredients); // 재료 줄에 양이 있으면 그것만(같은 양이 순서 글에 또 나온다)
        return first.isEmpty() ? read(sys, lines, steps) : first;
    }

    private static List<Pair> read(String sys, List<Line> lines, List<String> original) {
        List<Pair> out = new ArrayList<>();
        switch (sys) {
            case "PL" -> { for (Line l : lines) polish(l, out); }
            case "RU" -> original.forEach(t -> scan(t, RU, RU_U, true, "", "", out));
            case "HU" -> original.forEach(t -> scan(t, HU, HU_U, false, "", "", out));
            default -> original.forEach(t -> scan(t, EN, "UK".equals(sys) ? UK : US, false, "(?:of\\s+)?(?:an?\\s+)?", "(?:\\s+and\\s+(?:an?|one)[- ](half|quarter))?", out));
        }
        return out.size() > MAX ? List.copyOf(out.subList(0, MAX)) : List.copyOf(out);
    }

    private static final Pattern ONE = Pattern.compile("фунтъ?|золотникъ?|funt|łut|garniec|kwater(?:ka|kę|ką)|kwart(?:a|ę|ą)|szklan(?:ka|kę|ką)", F);

    private static void scan(String text, Map<String, Double> words, List<Unit> units, boolean bare, String link, String more, List<Pair> out) {
        if (text == null) return;
        String q = "(" + DIGITS + "|" + String.join("|", words.keySet()) + ")";
        String unit = String.join("|", units.stream().map(x -> x.p().pattern()).toList());
        // 앞의 수(없어도 되는 말: 러시아어 "фунтъ муки" = 1푼트)와 단위
        Pattern p = Pattern.compile("(?<![\\w½¼¾⅓⅔⅛/.,])(?:" + q + more + "(?:\\s*(?:or|to|or to|lub|do|или|до|[-—–])\\s*" + q + more + ")?\\s+" + link + ")" + (bare ? "?" : "") + "(" + unit + ")(?!\\w)" + more, F);
        Matcher m = p.matcher(text);
        while (m.find()) {
            int g = more.isEmpty() ? 1 : 2; // 묶음 하나마다 뒤따르는 "and a half"
            Double a = num(m.group(1), words), b = num(m.group(1 + g), words);
            String un = m.group(1 + 2 * g);
            if (a == null) { // 수가 없으면 "фунтъ муки"처럼 단위 하나를 뜻하는 말꼴일 때만 1로 읽는다
                if (!bare || m.group(1) != null || !ONE.matcher(un).matches()) continue;
                a = 1.0;
            }
            double plusA = more.isEmpty() ? 0 : half(m.group(2)), plusB = more.isEmpty() ? 0 : half(m.group(4)), tail = more.isEmpty() ? 0 : half(m.group(6));
            Unit u = units.stream().filter(x -> x.p().matcher(un).matches()).findFirst().orElse(null);
            if (u == null) continue;
            double from = (a + plusA + (b == null ? tail : 0)) * u.size(), to = b == null ? 0 : (b + plusB + tail) * u.size();
            if (b != null && to <= from) continue; // "한두"가 아닌 글
            add(out, new Pair(null, phrase(text, m.start(), m.end()), amount(from, to, u.liquid()), u.key()));
        }
    }

    /** 폴란드 책: 재료 메모의 "oryg. 1 funt". 적힌 오늘의 양이 환산값과 맞을 때만(자료에 틀린 줄이 섞여 있다) */
    private static final Pattern ORYG = Pattern.compile("oryg\\.?:?\\s*([^;,(]+)", F);
    private static final Pattern NOW = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(kg|g|ml|l)", F);
    private static void polish(Line l, List<Pair> out) {
        if (l.note() == null || l.amount() == null) return;
        Matcher o = ORYG.matcher(l.note()), n = NOW.matcher(l.amount().strip());
        if (!o.find() || !n.matches()) return;
        String old = o.group(1).strip().replaceAll("[.]$", "");
        List<Pair> one = new ArrayList<>();
        scan(old, PL, PL_U, true, "", "", one);
        if (one.size() != 1 || old.length() > 40) return;
        Unit u = PL_U.stream().filter(x -> x.key().equals(one.getFirst().unit())).findFirst().orElseThrow();
        String s = n.group(2).toLowerCase(Locale.ROOT);
        boolean liquid = s.endsWith("l");
        double v = Double.parseDouble(n.group(1).replace(',', '.')) * (s.equals("kg") || s.equals("l") ? 1000 : 1);
        if (liquid != u.liquid()) { if (!u.liquid()) return; } // 되로 잰 가루는 무게로 바꿔 적혀 있다
        double[] r = range(one.getFirst().now());
        if (liquid || !u.liquid()) { if (v < r[0] * .88 || v > r[1] * 1.12) return; }
        else if (v < r[0] * .4 || v > r[1] * 1.5) return; // 무게 ÷ 부피가 먹을거리로 말이 되는 만큼만
        add(out, new Pair(l.name(), old, one.size() == 1 && liquid == u.liquid() ? amount(v, 0, liquid) : amount(v, 0, false), u.key()));
    }

    private static double[] range(String now) {
        Matcher m = Pattern.compile("([\\d.]+)(kg|g|ml|L)?").matcher(now);
        List<double[]> v = new ArrayList<>();
        while (m.find()) v.add(new double[] {Double.parseDouble(m.group(1)), m.group(2) == null ? 0 : m.group(2).equals("kg") || m.group(2).equals("L") ? 1000 : 1});
        double last = v.getLast()[1];
        double a = v.getFirst()[0] * (v.getFirst()[1] == 0 ? last : v.getFirst()[1]);
        return new double[] {a, v.getLast()[0] * last};
    }

    private static void add(List<Pair> out, Pair p) {
        if (out.stream().noneMatch(x -> x.old().equalsIgnoreCase(p.old()) && java.util.Objects.equals(x.what(), p.what()))) out.add(p);
    }

    private static double half(String s) { return s == null ? 0 : s.toLowerCase(Locale.ROOT).startsWith("h") ? .5 : .25; }

    private static Double num(String s, Map<String, Double> words) {
        if (s == null) return null;
        s = s.strip();
        if (s.matches("\\d+/\\d+")) { String[] f = s.split("/"); return f[1].matches("0+") ? null : Double.parseDouble(f[0]) / Double.parseDouble(f[1]); }
        Double f = FRAC.get(s.charAt(s.length() - 1));
        if (f != null) { String h = s.substring(0, s.length() - 1).strip(); return f + (h.isEmpty() ? 0 : Double.parseDouble(h)); }
        if (Character.isDigit(s.charAt(0))) return Double.parseDouble(s.replace(',', '.'));
        for (var e : words.entrySet()) if (Pattern.compile(e.getKey(), F).matcher(s).matches()) return e.getValue();
        return null;
    }

    private static final java.util.Set<String> STOP = new java.util.HashSet<>(List.of("and", "with", "in", "to", "into", "a", "an", "the", "of", "for", "then", "from", "which", "until", "it", "over", "on", "or", "add", "put", "at", "is", "be", "as", "them",
            "и", "въ", "в", "съ", "с", "на", "изъ", "до", "или", "és", "egy", "a", "az", "meg"));
    /** 원문에서 양과 바로 뒤 낱말 몇 개("three or four pints of broth") — 문장 부호에서 멈춘다 */
    private static String phrase(String text, int start, int end) {
        Matcher m = Pattern.compile("\\G\\s+([\\p{L}’'-]+)", F).matcher(text);
        int e = end;
        for (int i = 0, at = end; i < 4 && m.find(at); i++) {
            at = m.end();
            String w = m.group(1).toLowerCase(Locale.ROOT);
            if (i > 0 && STOP.contains(w) && !w.equals("of")) break;
            if (i == 0 && STOP.contains(w) && !w.equals("of")) break;
            if (!STOP.contains(w)) e = at;
        }
        return text.substring(start, e).replaceAll("\\s+", " ").strip();
    }

    static String amount(double from, double to, boolean liquid) {
        String a = one(from, liquid);
        if (to <= 0) return a;
        String b = one(to, liquid);
        String ua = a.replaceAll("[\\d.]", ""), ub = b.replaceAll("[\\d.]", "");
        return a.equals(b) ? a : (ua.equals(ub) ? a.substring(0, a.length() - ua.length()) : a) + "~" + b;
    }
    private static String one(double v, boolean liquid) {
        if (v >= 995) return trim(Math.round(v / 100) / 10.0) + (liquid ? "L" : "kg");
        double r = v < 10 ? Math.round(v * 2) / 2.0 : v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10;
        return trim(r) + (liquid ? "ml" : "g");
    }
    private static String trim(double d) { return d == Math.rint(d) ? String.valueOf((long) d) : String.valueOf(d); }
}
