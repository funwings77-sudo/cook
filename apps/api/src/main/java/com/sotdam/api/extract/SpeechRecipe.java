package com.sotdam.api.extract;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 받아 적은 요리 영상의 말(시각이 붙은 구간들)을 AI 없이 규칙으로 재료 · 분량 · 순서로 나눈다.
 * <ul>
 *   <li>재료: 낱말에서 조사를 떼고 재료 사전으로 확인한다. 바로 뒤(또는 앞)의 분량("두 큰술", "200g", "반 컵")을 붙인다.</li>
 *   <li>분량: 고유어 수(한 · 두 · 세 · 반 · 한두)와 한자어 큰 수(백 · 이백)를 숫자로 바꾼다.</li>
 *   <li>순서: 조리 동사(넣 · 볶 · 끓 · 섞 · 썰 …)가 있는 문장을 시각 순으로 모은다. "N분" 은 타이머로 쓴다.</li>
 * </ul>
 * 지어내지 않는다 — 말에 나온 것만 담고, 분량을 못 들은 재료는 분량을 비워 둔다.
 */
final class SpeechRecipe {
    private SpeechRecipe() {}

    record Ingredient(String name, String household, int atSecond, String slug) {}
    record Step(String text, int startSecond, Integer timerSeconds) {}
    record Result(List<Ingredient> ingredients, List<Step> steps, Integer servings) {}

    private static final String UNIT = "큰술|큰 술|밥숟가락|숟가락|숟갈|스푼|테이블스푼|작은술|작은 술|티스푼|찻숟가락|종이컵|컵|그램|g|킬로그램|kg|밀리리터|ml|리터|L|개|알|쪽|톨|대|줄기|줌|꼬집|모|봉지|봉|장|공기|마리|덩이|토막|팩|캔|통";
    private static final String NUM = "[0-9]+(?:\\.[0-9]+)?(?:/[0-9]+)?|한두|두세|서너|한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열|반|일|이|삼|사|오|육|칠|팔|구|십|백|이백|삼백|사백|오백|천";
    /** "두 큰술", "2큰술", "200 그램", "반 컵", "1컵 반" */
    private static final Pattern AMOUNT = Pattern.compile("(?<![가-힣0-9.])(" + NUM + ")\\s*(" + UNIT + ")(\\s*반)?"
            + "(?=$|[^가-힣]|씩|정도|쯤|을|를|은|는|이|가|에|도|로|만|과|와|하고|랑|이랑|넣|정)");
    private static final Pattern VAGUE = Pattern.compile("(약간|조금|적당량|적당히|한 꼬집|살짝|톡톡)");
    private static final Pattern PARTICLE = Pattern.compile("(을|를|이|가|은|는|도|에|에다|에다가|와|과|랑|이랑|하고|으로|로|만|까지|부터|이나|나|의|좀|두|요)+$");
    private static final Pattern MINUTES = Pattern.compile("([0-9]+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|이십|삼십)\\s*분(?:\\s*([0-9]+|삼십)\\s*초)?");
    private static final Pattern SERVINGS = Pattern.compile("([0-9]+|한|두|세|네|다섯|여섯)\\s*(인분|명|사람)");
    private static final Pattern COOK_VERB = Pattern.compile(
            "(넣|볶|끓|섞|썰|다지|다져|굽|구워|부치|부쳐|튀기|튀겨|데치|데쳐|삶|졸이|졸여|무치|무쳐|버무리|버무려|올리|올려|뿌리|뿌려|두르|둘러|담|익히|익혀|재우|재워|찌|쪄|저어|젓|불을 끄|불 끄|뒤집|건지|건져|씻|헹구|헹궈|불리|불려|자르|잘라|깎|깍|빼|붓|부어|녹이|녹여|풀어|풀|으깨|채썰|어슷|썰어|간을|맛을 보|완성)");
    /** 요리 이름 낱말(김치볶음밥 · 된장찌개 · 계란말이 …)은 재료로 보지 않는다 */
    private static final Pattern DISH_WORD = Pattern.compile(".*(볶음밥|덮밥|비빔밥|김밥|찌개|전골|국밥|국수|탕|볶음|무침|조림|구이|찜|전|말이|샐러드|파스타|스튜|수프|라면|떡볶이|부침개|튀김)$");
    /** 인사 · 소개 문장("오늘은 ○○을 만들어 볼게요")은 순서가 아니다 */
    private static final Pattern INTRO = Pattern.compile("(만들어\\s*볼|만들어\\s*보겠|만들어\\s*봤|해\\s*볼게|해\\s*보겠|소개해|안녕하세요|구독|좋아요)");
    /** 받아쓰기가 '두'를 '도'로 적는 일이 잦다("밥도 공기" → "밥 두 공기") */
    private static final Pattern DO_UNIT = Pattern.compile("([가-힣])도\\s+(" + UNIT + ")(?=$|[^가-힣]|씩|정도|을|를|에|넣)");
    private static final String[] NOT_INGREDIENT = {"불", "간", "맛", "물기", "기름기", "냄비", "팬", "프라이팬", "그릇", "접시", "뚜껑", "칼", "도마"};

    static final Map<String, Double> NATIVE = new LinkedHashMap<>();
    static {
        NATIVE.put("한두", 1.5); NATIVE.put("두세", 2.5); NATIVE.put("서너", 3.5);
        NATIVE.put("한", 1.0); NATIVE.put("두", 2.0); NATIVE.put("세", 3.0); NATIVE.put("석", 3.0); NATIVE.put("네", 4.0); NATIVE.put("넉", 4.0);
        NATIVE.put("다섯", 5.0); NATIVE.put("여섯", 6.0); NATIVE.put("일곱", 7.0); NATIVE.put("여덟", 8.0); NATIVE.put("아홉", 9.0); NATIVE.put("열", 10.0);
        NATIVE.put("반", 0.5);
        NATIVE.put("일", 1.0); NATIVE.put("이", 2.0); NATIVE.put("삼", 3.0); NATIVE.put("사", 4.0); NATIVE.put("오", 5.0); NATIVE.put("육", 6.0);
        NATIVE.put("칠", 7.0); NATIVE.put("팔", 8.0); NATIVE.put("구", 9.0); NATIVE.put("십", 10.0);
        NATIVE.put("백", 100.0); NATIVE.put("이백", 200.0); NATIVE.put("삼백", 300.0); NATIVE.put("사백", 400.0); NATIVE.put("오백", 500.0); NATIVE.put("천", 1000.0);
    }

    static String number(String raw) {
        Double v = NATIVE.get(raw);
        if (v == null) return raw;
        return v == Math.floor(v) ? String.valueOf(v.intValue()) : (v == 0.5 ? "1/2" : String.valueOf(v));
    }

    static String unit(String u) {
        return switch (u.replace(" ", "")) {
            case "밥숟가락", "숟가락", "숟갈", "스푼", "테이블스푼" -> "큰술";
            case "티스푼", "찻숟가락" -> "작은술";
            case "그램" -> "g";
            case "킬로그램" -> "kg";
            case "밀리리터" -> "ml";
            case "리터" -> "L";
            case "봉" -> "봉지";
            default -> u.replace(" ", "");
        };
    }

    /** "두 큰술" → "2큰술", "1컵 반" → "1과 1/2컵", "반 컵" → "1/2컵" */
    static String household(Matcher m) {
        String n = m.group(1);
        String u = m.group(2);
        String half = m.group(3);
        String num = number(n);
        String un = unit(u);
        if (half != null && !half.isBlank() && !"1/2".equals(num)) return num + "과 1/2" + un;
        return num + un;
    }

    /** 시각이 붙은 문장 */
    record Sentence(String text, int second) {}

    static List<Sentence> sentences(List<Transcriber.Segment> segments) {
        List<Sentence> out = new ArrayList<>();
        for (Transcriber.Segment s : segments) {
            if (s.text() == null) continue;
            for (String part : s.text().split("(?<=[.?!。])\\s+|(?<=요)\\s+(?=[가-힣])|(?<=다)\\s+(?=[가-힣])")) {
                String t = part.strip();
                if (t.length() >= 2) out.add(new Sentence(t, (int) Math.floor(s.start())));
            }
        }
        return out;
    }

    static String stripParticle(String word) {
        String w = word.replaceAll("[^가-힣a-zA-Z]", "");
        String stripped = PARTICLE.matcher(w).replaceFirst("");
        return stripped.length() >= 1 ? stripped : w;
    }

    static Result parse(List<Transcriber.Segment> segments, Function<String, String> matchSlug) {
        List<Sentence> ss = sentences(segments);
        Map<String, Ingredient> ings = new LinkedHashMap<>();
        List<Step> steps = new ArrayList<>();
        Integer servings = null;

        for (Sentence s : ss) {
            if (servings == null) {
                Matcher sv = SERVINGS.matcher(s.text());
                if (sv.find()) {
                    String n = number(sv.group(1));
                    try { int v = Integer.parseInt(n); if (v >= 1 && v <= 12) servings = v; } catch (NumberFormatException ignored) { }
                }
            }
            // 재료: 낱말마다 사전 확인
            String said = DO_UNIT.matcher(s.text()).replaceAll("$1 두 $2");
            String[] words = said.split("\\s+");
            for (int i = 0; i < words.length; i++) {
                String w = stripParticle(words[i]);
                if (w.length() < 1 || isNotIngredient(w) || (w.length() >= 3 && DISH_WORD.matcher(w).matches())) continue;
                String slug = matchSlug.apply(w);
                if (slug == null) continue;
                String household = amountNear(words, i, matchSlug);
                Ingredient prev = ings.get(slug);
                if (prev == null) ings.put(slug, new Ingredient(w, household, s.second(), slug));
                else if (prev.household() == null && household != null)
                    ings.put(slug, new Ingredient(prev.name(), household, prev.atSecond(), slug));
            }
            // 순서: 조리 동사가 있는 문장
            StringBuilder verbs = new StringBuilder();
            for (String word : words) if (!DISH_WORD.matcher(stripParticle(word)).matches()) verbs.append(word).append(' ');
            if (COOK_VERB.matcher(verbs).find() && s.text().length() >= 4 && !INTRO.matcher(s.text()).find()) {
                String text = tidy(said);
                if (!steps.isEmpty() && steps.get(steps.size() - 1).text().equals(text)) continue;
                steps.add(new Step(text, s.second(), timer(s.text())));
            }
        }
        return new Result(List.copyOf(ings.values()), mergeShort(steps), servings);
    }

    private static boolean isNotIngredient(String w) {
        for (String n : NOT_INGREDIENT) if (n.equals(w)) return true;
        return false;
    }

    /** 재료 낱말 바로 뒤 세 낱말 안의 분량, 없으면 바로 앞 두 낱말 안("두 큰술 간장") */
    static String amountNear(String[] words, int i, Function<String, String> matchSlug) {
        StringBuilder after = new StringBuilder(words[i]);
        for (int k = i + 1; k < Math.min(words.length, i + 4); k++) after.append(' ').append(words[k]);
        String tail = after.substring(words[i].length());
        Matcher m = AMOUNT.matcher(tail);
        if (m.find() && m.start() <= 3) return household(m);
        // 낱말 자체에 붙은 분량("간장2큰술")
        Matcher self = AMOUNT.matcher(words[i]);
        if (self.find()) return household(self);
        Matcher v = VAGUE.matcher(tail);
        if (v.find() && v.start() <= 3) return v.group(1).contains("꼬집") ? "1꼬집" : "약간";
        // 앞쪽 분량("두 큰술 간장")은, 그 분량이 앞 재료의 것("간장 두 스푼, 설탕")이 아닐 때만
        if (i >= 1 && !words[i - 1].matches(".*[,.]$")) {
            for (int n = 1; n <= 2 && i - n >= 0; n++) {
                String before = String.join(" ", java.util.Arrays.copyOfRange(words, i - n, i));
                Matcher b = AMOUNT.matcher(before);
                if (b.find() && b.start() == 0 && b.end() >= before.length() - 1) {
                    boolean ownedByPrev = i - n - 1 >= 0 && matchSlug.apply(stripParticle(words[i - n - 1])) != null;
                    return ownedByPrev ? null : household(b);
                }
            }
        }
        return null;
    }

    static Integer timer(String text) {
        Matcher m = MINUTES.matcher(text);
        if (!m.find()) return null;
        String n = number(m.group(1));
        int min;
        try { min = "이십".equals(m.group(1)) ? 20 : "삼십".equals(m.group(1)) ? 30 : Integer.parseInt(n); } catch (NumberFormatException e) { return null; }
        int sec = 0;
        if (m.group(2) != null) sec = "삼십".equals(m.group(2)) ? 30 : Integer.parseInt(m.group(2));
        int total = min * 60 + sec;
        return total > 0 && total <= 3 * 3600 ? total : null;
    }

    /** 말버릇 · 군더더기 정리 */
    static String tidy(String t) {
        String s = t.replaceAll("(^|\\s)(자|그리고|그 다음에|그다음에|이제|그럼|네|음|어|아|요렇게|이렇게|저렇게|막)(?=\\s)", " ")
                .replaceAll("\\s{2,}", " ").strip();
        if (s.isEmpty()) s = t.strip();
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    /** 아주 짧은 순서(10자 미만)는 다음 순서와 합친다. 30단계까지 */
    static List<Step> mergeShort(List<Step> steps) {
        List<Step> out = new ArrayList<>();
        Step pending = null;
        for (Step s : steps) {
            if (pending != null) {
                s = new Step(pending.text() + " " + s.text(), pending.startSecond(), pending.timerSeconds() != null ? pending.timerSeconds() : s.timerSeconds());
                pending = null;
            }
            if (s.text().length() < 10) { pending = s; continue; }
            out.add(s);
        }
        if (pending != null) out.add(pending);
        return out.size() > 30 ? out.subList(0, 30) : out;
    }
}
