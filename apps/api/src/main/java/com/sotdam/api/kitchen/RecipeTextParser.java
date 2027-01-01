package com.sotdam.api.kitchen;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 레시피 글(메모 · 블로그 · 영상 설명란 · 사진에서 읽은 글)을 AI 없이 규칙으로 이름 · 재료 · 분량 · 순서로 나눈다.
 * 원칙: 지어내지 않는다(분량이 없으면 비운다) · 잃어버리지 않는다(어디에도 못 넣은 줄은 leftover 로 돌려준다) · 적힌 글자를 바꾸지 않는다.
 */
final class RecipeTextParser {
    private RecipeTextParser() {}

    record Item(String name, String amount, String note) {}
    record Parsed(String title, String summary, Integer servings, Integer minutes, List<Item> items, List<String> steps, List<String> leftover) {}

    // ───────── 분량 ─────────
    private static final String VF = "½⅓⅔¼¾⅛⅜⅝⅞";
    private static final String N1 = "(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\\.[0-9]+)?";
    /** 1 · 1,000 · 1.5 · 1/2 · 1½ · 1과 1/2 · 1 1/2 · ½ */
    private static final String NUM = "(?:" + N1 + "(?:\\s?/\\s?[0-9]+|\\s?[" + VF + "]|\\s?(?:과|와|と|\\+|\\s)\\s?[0-9]+/[0-9]+)?|[" + VF + "])";
    private static final String RANGE = NUM + "(?:\\s?[~\\-–∼〜]\\s?" + NUM + ")?";
    private static final String UNIT_KO = "테이블스푼|티스푼|큰스푼|작은스푼|밥숟가락|찻숟가락|아빠숟가락|숟가락|큰\\s?술|작은\\s?술|밥술|숟갈|수저|스푼|스픈|국자|주걱|종이컵|소주잔|머그컵|컵|공기|그릇|대접|사발"
            + "|봉지|봉|포기|포대|포|팩|캔|병|통|박스|상자|덩어리|덩이|조각|토막|마리|줄기|묶음|송이|뿌리|자루|가닥|꼬집|꼬치|방울|바퀴|인분|스틱|그램|킬로그램|킬로|밀리리터|리터|시트|개입|개|알|모|대|줄|단|줌|장|쪽|톨|근|판|잎|되|말|홉|손|구|술|티백|등분|회분|입|움큼|주먹|컷|벌|뭉치|망|쌍|뼘|블록|블럭|인치|묵음|무더기|타래|사리|가락|팩|큰거|컬레|T스푼|t스푼|번\\s?(?:갈기|짜\\s?넣기|뿌리기|돌리기)|비율|분량|접시|켤레|세트|회|개분|찻잔|술잔|와인잔|유리잔|잔|숟";
    private static final String UNIT_SYM = "CUPS|CUP|Cup|cups|cup|C|inch|kg|KG|Kg|㎏|mg|g|G|㎖|㎎|ℓ|㏄|ml|mL|ML|Ml|cc|CC|dl|L|l|TBSP|Tbsp|tbsp|TSP|Tsp|tsp|TS|Ts|ts|T|t|cm|㎝|mm|%";
    private static final String UNIT_JA = "個分|個|本|枚|片|束|袋|缶|丁|カップ|切れ|かけ|株|合|杯|匹|グラム|cc|房|玉|人分|人前|包|节|根|颗|勺|克|毫升|斤|两|只|把|块|瓣|碗|少々";
    private static final String TAIL_OK = "(?=$|[^가-힣A-Za-z]|씩|정도|쯤|반|가량|내외|이상|이하|분량|이나|또는|어치|짜리)";
    /** 숫자 + 단위 */
    private static final String MEASURED = "(?:" + RANGE + "\\s?(?:cm|㎝|mm)?\\s?[x×X*]\\s?)?" + RANGE + "\\s?(?:(?:" + UNIT_KO + ")" + TAIL_OK + "|(?:" + UNIT_SYM + ")(?![A-Za-z])|(?:" + UNIT_JA + "))(?:\\s?반(?![가-힣]))?";
    /** 우리말 수 + 단위: "한 줌", "반 근", "두 큰술" */
    private static final String NATIVE = "(?<![가-힣])(?:몇|한두|두세|두어|서너|너댓|한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열|스무|반의\\s?반|반)\\s?(?:" + UNIT_KO + ")" + TAIL_OK + "(?:\\s?반(?![가-힣]))?";
    private static final String VAGUE = "(?<![가-힣])(?:아주\\s)?(?:약간씩|약간|조금씩|조금|적당량|적당히|적당|적량|소량|취향껏|취향대로|기호에\\s?맞게|기호대로|원하는\\s?만큼|(?:잠길|덮을|바를|뿌릴|튀길)\\s?만큼|필요하면|필요\\s?시|입맛에\\s?맞게|필요한\\s?만큼|넉넉히|넉넉하게|듬뿍|톡톡|살짝|선택\\s?사항|선택|한꼬집|한줌|한바퀴|to taste|as needed|少々|適量|适量|少许)(?![가-힣])";
    private static final String JA_PRE = "(?:大さじ|小さじ|カップ)\\s?" + RANGE + "(?:\\s?弱|\\s?強)?";
    private static final String ABOUT = "(?:(?<![가-힣])(?:약|대략|각각|각|총)\\s?)?";
    private static final String ONE = "(?:" + JA_PRE + "|" + ABOUT + "(?:" + MEASURED + "|" + NATIVE + ")|" + VAGUE + ")";
    private static final String QUAL = "(?:\\s?(?:정도|쯤|씩|가량|내외|이상|이하|분량|어치))";
    private static final String PAREN = "(?:\\s?\\([^()]*\\))";
    /** 분량 한 덩어리 전체: "1모(300g)", "2컵 반", "200g 정도", "1개 또는 50g" */
    static final Pattern AMOUNT = Pattern.compile(ONE + "(?:" + QUAL + "|" + PAREN + "|\\s?(?:또는|혹은|이나|or|=|\\+|~|,)\\s?" + ONE + "|\\s" + ONE + ")*");
    /** 단위 없이 숫자로 끝남: "계란 2", "양파 1/2" */
    private static final Pattern BARE_NUMBER = Pattern.compile("(" + RANGE + "\\s?씩?)(" + PAREN + ")?\\s*$");
    private static final Pattern EN_LEAD = Pattern.compile("^(" + RANGE + "(?:\\s?\\([^()]*\\))?\\s?(?:(?:fluid ounces?|fl\\.? oz|tablespoons?|teaspoons?|tbsps?|tsps?|cups?|ounces?|oz|pounds?|lbs?|grams?|kilograms?|milliliters?|millilitres?|liters?|litres?|kg|g|ml|l|cloves?|cans?|packages?|pkgs?|sticks?|slices?|pieces?|bunch(?:es)?|sprigs?|stalks?|heads?|pinch(?:es)?|dash(?:es)?|handfuls?|quarts?|pints?|inch(?:es)?|jars?|bottles?|drops?)\\b\\.?)?)\\s+(?:of\\s+)?(.+)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern HANGUL = Pattern.compile("[가-힣]");
    private static final Pattern LETTER = Pattern.compile("\\p{L}");

    // ───────── 줄의 종류 ─────────
    private static final String PAREN_OPT = "(?:\\s*\\(([^)]*)\\)|\\s+([0-9]+\\s?(?:[~\\-]\\s?[0-9]+\\s?)?(?:인분|인\\s?기준|명).*?))?";
    private static final Pattern ING_HEAD = Pattern.compile("^(?:(?:기본|필수|메인|주요?|부|추가|준비할?|필요한?|요리|음식|들어가는|사용한?)\\s?)?(?:재료|식재료|준비물|계량)(?:\\s?(?:들|준비|목록|소개|안내|및\\s?분량|와\\s?분량|\\s분량))?" + PAREN_OPT
            + "$|^(?:ingredients?(?:\\s+list)?|what you(?:'|’)ll need|you will need|材料|食材|用料|原料)(?:\\s*[\\((]([^)\\)]*)[\\))])?$", Pattern.CASE_INSENSITIVE);
    /** 재료 묶음 이름: "양념장", "고기 밑간", "소스 재료" */
    private static final Pattern GROUP_HEAD = Pattern.compile("^((?:[가-힣]{1,8}\\s?){0,2}(?:양념장?|소스|드레싱|육수|국물|반죽|고명|토핑|밑간|속재료|소\\s?재료|시럽|필링|크림|곁들임|양념\\s?재료|부재료|재료|絡み))" + PAREN_OPT + "$|^((?:for the .{2,30}|sauce|dressing|marinade|topping|filling|dough))$", Pattern.CASE_INSENSITIVE);
    private static final Pattern STEP_HEAD = Pattern.compile("^(?:(?:요리|조리|제조)\\s?)?(?:만드는\\s?(?:법|방법|순서|과정)|만들기|만드는\\s?방식|(?:조리|요리|제조)\\s?(?:법|방법|순서|과정)|레시피\\s?순서|순서|방법|과정|끓이는\\s?(?:법|방법|순서)|담그는\\s?(?:법|방법|순서))" + "(?:\\s*\\(([^)]*)\\))?$"
            + "|^(?:steps?|directions?|instructions?|method|preparation|procedure|how to (?:make|cook)(?: it)?|作り方|つくり方|手順|做法|步骤)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern TIP_HEAD = Pattern.compile("^(?:요리\\s?|조리\\s?|꿀\\s?)?(?:팁|tips?|참고(?:\\s?사항)?|주의(?:\\s?사항|할\\s?점)?|메모|보관\\s?(?:법|방법)?|notes?|노트|포인트|point|コツ|ポイント)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern LABEL_TITLE = Pattern.compile("^(?:제목|요리\\s?(?:명|이름)|메뉴(?:명)?|레시피\\s?(?:명|이름)|title|recipe)\\s*:\\s*(.+)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SERVINGS = Pattern.compile("([0-9]{1,2})(?:\\s?[~\\-–]\\s?[0-9]{1,2})?\\s?(?:인분|인\\s?기준|명\\s?(?:분|기준)|人分|人前|servings?|people)|(?:serves|servings?|yield|makes)\\s*:?\\s*([0-9]{1,2})", Pattern.CASE_INSENSITIVE);
    private static final Pattern HOUR_MIN = Pattern.compile("([0-9]{1,3})\\s?시간(?:\\s?([0-9]{1,2})\\s?분|\\s?(반))?|([0-9]{1,4})\\s?분(?![가-힣])|([0-9]{1,2})\\s?(?:hours?|hrs?)(?:\\s?([0-9]{1,2})\\s?(?:minutes?|mins?))?|([0-9]{1,4})\\s?(?:minutes?|mins?)", Pattern.CASE_INSENSITIVE);
    private static final Pattern META_WORD = Pattern.compile("(?i)인원|분량|기준|양|총|약|조리|요리|소요|걸리는|준비|시간|분|난이도|완성|인분|초급|중급|고급|쉬움|보통|어려움|상|중|하|서빙|열량|칼로리|kcal|serves|servings?|yield|makes|prep|cook|total|time|minutes?|mins?|hours?|hrs?|people|difficulty|easy|medium|hard|人分|人前|[0-9~\\-–:/|,.·()★☆\\s]");
    private static final Pattern NUMBERED = Pattern.compile("^(?:(?:step|스텝)\\s?\\.?\\s?([0-9]{1,2})\\s?[.):\\-]?|([0-9]{1,2})\\s?(?:단계|번)\\s?[.):\\-]?|([0-9]{1,2})(?:\\s?-\\s?[0-9]{1,2})?\\s?[.):](?![0-9])|\\(([0-9]{1,2})\\)|([①-⑳❶-❿]))(?!\\)?(?:에|의|을|를|과|와|이|가|은|는|로|으로|도|,|~|번)(?:\\s|[①-⑳]|에|는|도))\\s*(.*)$", Pattern.CASE_INSENSITIVE);
    /** "1 물을 끓인다"처럼 점 없이 번호만 */
    private static final Pattern NUMBERED_BARE = Pattern.compile("^([0-9]{1,2})\\s+(?=[가-힣])(.+)$");
    private static final Pattern TIMESTAMP = Pattern.compile("^[\\[(]?(?:[0-9]{1,2}:)?[0-9]{1,2}:[0-9]{2}[\\])]?\\s*(?:[~\\-–]\\s*(?:[0-9]{1,2}:)?[0-9]{1,2}:[0-9]{2})?\\s*[-–:|]?\\s*(.*)$");
    private static final Pattern DROP = Pattern.compile("^(?:https?://\\S+|www\\.\\S+|(?:#[^\\s#]+\\s*)+)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern PROMO = Pattern.compile("구독|좋아요\\s?(?:와|랑|도|를|는|꾹|부탁|알림|눌러)|알림\\s?설정|팔로우|인스타그램|비즈니스|맛있게\\s?(?:드세요|드시|먹)|감사합니다|안녕하세요|^(?:인트로|아웃트로|오프닝|엔딩|intro|outro|시작|끝)$", Pattern.CASE_INSENSITIVE);

    // ───────── 조리 문장 ─────────
    private static final Pattern SENTENCE_END = Pattern.compile("(?:요|니다|세요|시다|하자|죠|ました|ます|る)[.!~^ㅎㅋ)\\s]*$");
    private static final Pattern PARTICLE = Pattern.compile("[가-힣)](?:을|를|에|에서|으로|로|고|서|면|까지|은|는|와|과|도|만|후|뒤|어|아|여|게|이|가)\\s");
    /** 목적어 · 이어 주는 말이 뚜렷한 것만("당면 한줌" · "굵은 소금"을 문장으로 보지 않게) */
    private static final Pattern STRONG_PARTICLE = Pattern.compile("[가-힣)](?:을|를|에|에서|으로|고|어서|아서|여서|후|뒤)\\s");
    private static final Pattern NOMINAL = Pattern.compile("(?:썰|볶|끓이|넣|섞|굽|찌|삶|데치|무치|버무리|졸이|조리|담|담그|붓|뿌리|올리|다지|재우|재워두|식히|풀|자르|만들|준비하|하|내|얹|두르|씻|헹구|갈|저어주|젓|뒤집|빼|꺼내|놓|두|치|튀기|부치|익히|절이|불리|말|싸|빚|펴|바르|채우|까|벗기|거르|짜|맞추|마무리하|손질하|주)기[.!)\\s]*$|(?:손질|마무리|완성|밑간|세척)(?:하기)?[.!)\\s]*$");
    private static final Pattern NOMINAL_M = Pattern.compile("(?:함|줌|임|음|움|금|침|김|림|둠|썲|썸|냄|뺌|섬)[.!)\\s]*$");
    private static final Pattern EN_VERB = Pattern.compile("^(?:add|mix|bake|cook|stir|heat|boil|whisk|combine|pour|place|preheat|cut|chop|slice|season|serve|simmer|fry|roast|remove|drain|let|bring|cover|in a|using|transfer|melt|beat|fold|knead|roll|grease|sprinkle|spread|turn|reduce|blend|toss|marinate|then|once|when|put|take|wash|peel|grill|saut[eé]|steam|cool|chill|garnish|set|make)\\b.*", Pattern.CASE_INSENSITIVE);

    /** '끓인다' · '넣는다' · '썬다'처럼 ㄴ다로 끝남('바다' · '다시다'는 아님) */
    private static boolean endsNda(String s) {
        String t = s.replaceAll("[.!~^ㅎㅋ)\\s]+$", "");
        if (!t.endsWith("다") || t.length() < 2) return false;
        char c = t.charAt(t.length() - 2);
        return c >= '가' && c <= '힣' && (c - 0xAC00) % 28 == 4;
    }

    /** 조리 설명 문장인가(재료 줄이 아니라) */
    static boolean isSentence(String s) {
        String t = s.trim();
        if (t.length() < 3) return false;
        if (SENTENCE_END.matcher(t).find() || endsNda(t)) return true;
        if (!HANGUL.matcher(t).find()) return EN_VERB.matcher(t).matches() || (t.length() > 45 && t.endsWith("."));
        if (t.matches(".*(?:썰기|다지기|채썰기|손질)$") && !STRONG_PARTICLE.matcher(t).find() && AMOUNT.matcher(t).find()) return false; // "감자 2개 큼직하게 썰기"는 재료
        if (NOMINAL.matcher(t).find()) return !endsWithAmount(t) && (t.contains(" ") || t.length() > 5);
        return NOMINAL_M.matcher(t).find() && STRONG_PARTICLE.matcher(t).find() && !endsWithAmount(t) || t.length() > 30 && t.endsWith(".") && PARTICLE.matcher(t).find();
    }

    private static boolean endsWithAmount(String s) {
        Matcher m = AMOUNT.matcher(s);
        int end = -1;
        while (m.find()) end = m.end();
        return end == s.length();
    }

    /** 문장이 끝난 줄인가(아니면 사진 글처럼 줄이 접힌 것) */
    private static boolean complete(String s) {
        return s.matches(".*[.!?。:)]\\s*$") || isSentence(s) || NOMINAL_M.matcher(s).find();
    }

    // ───────── 글자 정리 ─────────
    static String normalize(String text) {
        StringBuilder b = new StringBuilder(text.length());
        String t = text.replace("\r\n", "\n").replace('\r', '\n').replaceAll("([0-9])\\uFE0F?\\u20E3", "$1. ");
        for (int i = 0; i < t.length(); i++) {
            char c = t.charAt(i);
            if (c >= '０' && c <= '９') b.append((char) (c - '０' + '0'));
            else if (c == '：') b.append(':');
            else if (c == '，' || c == '、') b.append(", ");
            else if (c == '（') b.append('(');
            else if (c == '）') b.append(')');
            else if (c == '／') b.append('/');
            else if (c == '⁄') b.append('/');
            else if (c == '\u00A0' || c == '\u3000' || c == '\u2002' || c == '\u2003' || c == '\u2009') b.append(' ');
            else if (c == '\u200B' || c == '\u200C' || c == '\u200D' || c == '\u2060' || c == '\uFEFF' || c == '\uFE0F') { /* 보이지 않는 글자 */ }
            else b.append(c);
        }
        return b.toString();
    }

    /** 줄 앞뒤의 꾸밈(글머리표 · 이모지 · 별표)을 뗀다. 괄호와 숫자는 남긴다 */
    static String undecorate(String line) {
        String s = line.replace("**", "").replace("__", "").strip();
        s = s.replaceFirst("^[^\\p{L}\\p{N}(\\[<【〈《「『" + VF + "①-⑳❶-❿#]+", "");
        s = s.replaceFirst("^#+\\s+", "").replaceFirst("^#+(?=[^\\s#]+\\s*$)", "#");
        s = s.replaceFirst("^(?:□|☐|\\[\\s?[xX ]?\\s?])\\s*", "");
        return s.replaceFirst("[\\s\\p{So}\\p{Cn}\\p{Cs}\\p{Sk}♥♡★☆~*]+$", "").strip();
    }

    /** 머리말 비교용: 둘러싼 괄호 · 끝의 콜론을 뗀다 */
    private static String headText(String s) {
        String t = s.replaceAll("^[\\[<【〈《「『(]+\\s*", "").replaceAll("\\s*[\\]>】〉》」』]+\\s*:?\\s*$", "").replaceAll("\\s*[:\\-]\\s*$", "").strip();
        if (t.endsWith(")") && !t.contains("(")) t = t.substring(0, t.length() - 1).strip();
        t = t.replaceFirst("^[0-9]{1,2}\\s?[.)]\\s*(?=재료|만드는|조리|요리\\s?순서|ingredients|instructions)", "");
        return t.replaceAll("[\\]>】〉》」』]\\s*(?=\\()", " ").replaceAll("[\\]>】〉》」』]\\s*(?=[0-9])", " ").strip();
    }

    private static boolean bracketed(String s) { return s.matches("^[\\[<【〈《「『].*[\\]>】〉》」』]\\s*:?$"); }

    // ───────── 재료 ─────────
    /** 한 줄을 재료 하나씩으로 나눈다(괄호 안 · 1,000 · 1/2 는 나누지 않는다) */
    static List<String> split(String line) {
        List<String> parts = new ArrayList<>();
        int depth = 0, from = 0;
        boolean pairs = line.chars().filter(x -> x == '(').count() == line.chars().filter(x -> x == ')').count(); // 괄호를 안 닫은 줄은 괄호를 무시
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (!pairs) depth = 0;
            else if (c == '(' || c == '[') depth++;
            else if (c == ')' || c == ']') depth = Math.max(0, depth - 1);
            if (depth > 0) continue;
            boolean digitBefore = i > 0 && Character.isDigit(line.charAt(i - 1)), digitAfter = i + 1 < line.length() && Character.isDigit(line.charAt(i + 1));
            boolean cut = (c == ',' && !(digitBefore && digitAfter && line.substring(i + 1).matches("[0-9]{3}(?![0-9]).*"))) || c == ';' || c == '|' || c == '·' || c == '•' || c == 'ㆍ'
                    || (c == '/' && !(digitBefore && digitAfter) && !(i > 0 && (line.charAt(i - 1) == 'w')));
            if (c == '/' && cut) cut = i > 0 && (line.charAt(i - 1) == ' ' || HANGUL.matcher(line.substring(i - 1, i)).matches() || line.charAt(i - 1) == ')' || digitBefore || Character.isLetter(line.charAt(i - 1)));
            if (cut && (c == '·' || c == '•' || c == 'ㆍ' || c == '/' && !(i > 0 && line.charAt(i - 1) == ' '))) cut = endsWithAmount(line.substring(from, i).strip());
            if (cut) { parts.add(line.substring(from, i).strip()); from = i + 1; }
        }
        parts.add(line.substring(from).strip());
        parts.removeIf(String::isEmpty);
        boolean hangul = HANGUL.matcher(line).find();
        if (!hangul && parts.size() > 1 && !parts.stream().allMatch(p -> EN_LEAD.matcher(p).matches() || AMOUNT.matcher(p).find())) return List.of(line.strip());
        // "소고기, 양고기 또는 닭고기 450g" — 고를 수 있는 재료 하나
        if (parts.size() > 1 && parts.size() <= 6 && parts.get(parts.size() - 1).matches(".+\\s(?:또는|혹은|중)\\s.+")
                && parts.subList(0, parts.size() - 1).stream().noneMatch(p -> AMOUNT.matcher(p).find() || p.matches(".*[0-9].*")) && AMOUNT.matcher(parts.get(parts.size() - 1)).find())
            return List.of(line.replaceAll("\\s*,\\s*", " · ").strip());
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            // "대파 1대, 송송 썬 것" · "토마토, 1개" — 앞 재료에 붙는 말
            boolean aside = !out.isEmpty() && (p.matches(".*(?:것|썰기|다지기|손질|다져서|썰어서|썬\\s?거)$") && !AMOUNT.matcher(p).find()
                    || AMOUNT.matcher(p).matches() && !out.get(out.size() - 1).matches(".*[0-9].*") && AMOUNT.matcher(p).lookingAt() && !p.matches(VAGUE));
            if (!out.isEmpty() && !aside && AMOUNT.matcher(p).matches() && !p.matches(VAGUE)) { out.set(out.size() - 1, out.get(out.size() - 1) + ", " + p); continue; } // "1줌, 20g"
            if (aside) out.set(out.size() - 1, out.get(out.size() - 1) + (AMOUNT.matcher(p).matches() ? " " + p : ", " + p));
            else out.addAll(splitSpaced(p));
        }
        // "소금, 후추 약간" → 둘 다 약간
        for (int i = out.size() - 2; i >= 0; i--) {
            Matcher v = Pattern.compile("^.+?\\s(" + VAGUE + "|(?:각각|각)\\s?" + MEASURED + ")$").matcher(out.get(i + 1));
            if (v.matches() && !AMOUNT.matcher(out.get(i)).find() && !out.get(i).matches(".*[0-9].*") && hangul) out.set(i, out.get(i) + " " + v.group(1));
        }
        return out;
    }

    /** "계란 3개 물 150ml 대파 1대" → 셋. 이름-분량이 거듭될 때만 */
    private static List<String> splitSpaced(String s) {
        List<int[]> hits = new ArrayList<>();
        Matcher m = AMOUNT.matcher(s);
        while (m.find()) {
            if (depthAt(s, m.start()) > 0) continue;
            if (m.start() == 0 && m.end() < s.length()) return List.of(s); // 분량이 앞에 오는 줄
            if (m.start() > 0 && Character.isLetter(s.charAt(m.start() - 1)) && !Character.isDigit(s.charAt(m.start()))) continue;
            hits.add(new int[]{m.start(), m.end()});
        }
        if (hits.size() < 2) return List.of(s);
        List<String> out = new ArrayList<>();
        int from = 0;
        for (int i = 0; i + 1 < hits.size(); i++) {
            int end = hits.get(i)[1];
            String between = s.substring(end, hits.get(i + 1)[0]);
            String b = between.strip();
            if (!between.startsWith(" ") || b.isEmpty() || b.matches("^(?:또는|혹은|이나|or)\\b.*|^(?:또는|혹은)\\s.*") || !LETTER.matcher(b).find() || b.matches(".*(?:것|거|크기|사이즈|기준|약|또는|혹은|각|정도|으로|에|짜리)$")) continue;
            out.add(s.substring(from, end).strip());
            from = end;
        }
        out.add(s.substring(from).strip());
        return out;
    }

    private static int depthAt(String s, int at) {
        int d = 0;
        for (int i = 0; i < at; i++) { if (s.charAt(i) == '(') d++; else if (s.charAt(i) == ')') d = Math.max(0, d - 1); }
        return d;
    }

    private static final Pattern ITEM_NUMBER = Pattern.compile("^\\s*(?:[0-9]{1,2}\\s?[.)]\\s+|[①-⑳❶-❿]\\s*)(?=\\p{L})");
    private static final Pattern COLON = Pattern.compile("\\s*:\\s*|\\t+|\\s+[-–—=]\\s+|\\s*(?:…+|·{2,}|\\.{2,}|-{2,}|_{2,})\\s*");

    /** 재료 한 줄 → 이름 · 분량(없으면 빈칸) · 메모 */
    static Item item(String raw) {
        if (raw == null) return null;
        String line = ITEM_NUMBER.matcher(normalize(raw).strip().replaceFirst("^[-*•·▪◦‣✔✓✅○●◆◇■□▶]+\\s*", "")).replaceFirst("").strip();
        line = line.replaceFirst("[.。]$", "").strip();
        if (line.isEmpty() || line.length() > 200 || !LETTER.matcher(line).find()) return null;
        String[] two = COLON.split(line, 2);
        if (two.length == 2 && LETTER.matcher(two[0]).find() && !two[1].isBlank()) {
            if (AMOUNT.matcher(two[0].strip()).matches() && !AMOUNT.matcher(two[1].strip()).lookingAt()) return build(two[1].strip(), two[0].strip(), null);
            Matcher a = AMOUNT.matcher(two[1].strip());
            if (a.lookingAt() && a.end() < two[1].strip().length()) return build(two[0], a.group(), two[1].strip().substring(a.end()));
            return build(two[0], two[1].strip(), null);
        }
        if (two.length == 2 && LETTER.matcher(two[0]).find()) line = two[0].strip();

        // 영어: 분량이 앞에
        if (!HANGUL.matcher(line).find() && line.matches("^[0-9" + VF + "].*")) {
            Matcher en = EN_LEAD.matcher(line);
            if (en.matches() && en.group(2).matches("^[A-Za-zÀ-ÿ(].*")) return english(en.group(2), en.group(1));
        }
        // "200g 박력분", "2개 달걀", "한 줌 시금치"
        Matcher lead = AMOUNT.matcher(line);
        if (lead.lookingAt() && lead.end() < line.length() && line.charAt(lead.end()) == ' ') {
            String rest = line.substring(lead.end()).strip();
            if (!rest.isEmpty() && LETTER.matcher(rest).find() && !AMOUNT.matcher(rest).find() && !rest.startsWith("(")) return build(rest, lead.group().strip(), null);
        }
        // 이름 뒤의 분량
        Matcher m = AMOUNT.matcher(line);
        int at = 0;
        while (m.find(at)) {
            int s = m.start();
            at = Math.max(m.end(), s + 1);
            if (at > line.length()) break;
            String before = line.substring(0, s);
            if (depthAt(line, s) > 0 || !LETTER.matcher(before.replaceAll("\\([^)]*\\)", "")).find()) { if (at >= line.length()) break; continue; }
            char first = line.charAt(s);
            boolean digit = Character.isDigit(first) || VF.indexOf(first) >= 0;
            if (!digit && !before.endsWith(" ") && !before.endsWith(")") && !before.endsWith(",")) { if (at >= line.length()) break; continue; } // '대한 모' 같은 낱말 속
            String rest = line.substring(m.end()).strip();
            if (digit && !rest.isEmpty() && AMOUNT.matcher(rest).find() && !rest.startsWith("(") && !rest.startsWith(",") && AMOUNT.matcher(rest).replaceAll("").strip().length() > 0
                    && !before.endsWith(" ")) { continue; }
            return build(before.replaceFirst("[,\\s]+$", ""), m.group().strip(), rest.replaceFirst("^[,.\\s]+", ""));
        }
        // 괄호 안에만 분량: "간장(2큰술)"
        Matcher p = Pattern.compile("^([^()]+)\\(([^()]*)\\)$").matcher(line);
        if (p.matches() && AMOUNT.matcher(p.group(2).strip()).matches()) return build(p.group(1), p.group(2).strip(), null);
        // 단위 없는 숫자: "계란 2"
        Matcher b = BARE_NUMBER.matcher(line);
        if (b.find() && b.start() > 0 && Character.isWhitespace(line.charAt(b.start() - 1)) && LETTER.matcher(line.substring(0, b.start())).find())
            return build(line.substring(0, b.start()), line.substring(b.start()).strip(), null);
        return HANGUL.matcher(line).find() ? build(line, "", null) : english(line, "");
    }

    private static Item english(String name, String amount) {
        int c = -1, depth = 0;
        for (int i = 0; i < name.length() && c < 0; i++) { char x = name.charAt(i); if (x == '(') depth++; else if (x == ')') depth--; else if (x == ',' && depth == 0) c = i; }
        return c > 0 ? build(name.substring(0, c), amount, name.substring(c + 1)) : build(name, amount, null);
    }

    private static Item build(String rawName, String rawAmount, String rawNote) {
        String name = rawName.strip();
        while (name.matches(".*\\([^()]*\\([^()]*\\)[^()]*\\).*")) name = name.replaceAll("\\(([^()]*)\\(([^()]*)\\)([^()]*)\\)", "($1 $2 $3)"); // 겹친 괄호
        List<String> notes = new ArrayList<>();
        Matcher p = Pattern.compile("\\(([^()]*)\\)").matcher(name);
        StringBuilder sb = new StringBuilder();
        while (p.find()) { if (!p.group(1).isBlank()) notes.add(p.group(1).strip()); p.appendReplacement(sb, " "); }
        p.appendTail(sb);
        name = sb.toString().replaceAll("\\s{2,}", " ").replaceAll("^[\\s,:\\-]+|[\\s,:\\-]+$", "").strip();
        if (name.isEmpty() && !notes.isEmpty()) name = notes.remove(0);
        int comma = name.indexOf(", ");
        if (comma > 0) { notes.add(0, name.substring(comma + 2).strip()); name = name.substring(0, comma).strip(); }
        if (rawNote != null && !rawNote.isBlank()) {
            String n = rawNote.strip();
            if (n.startsWith("(") && n.endsWith(")") && n.indexOf(')') == n.length() - 1) n = n.substring(1, n.length() - 1).strip();
            if (!n.isBlank()) notes.add(n);
        }
        if (name.isEmpty() || !LETTER.matcher(name).find()) return null;
        String note = String.join(", ", notes);
        Matcher size = Pattern.compile("^(.+?)\\s((?:아주\\s)?(?:큰|작은|중간|중)\\s?(?:것|거|걸로|크기|사이즈))$").matcher(name);
        if (size.matches() && rawAmount != null && !rawAmount.isBlank()) { name = size.group(1); rawAmount = size.group(2) + " " + rawAmount.strip(); }
        String amount = rawAmount == null ? "" : rawAmount.strip().replaceFirst("[.,]$", "");
        return new Item(cut(name, 80), cut(amount, 100), note.isBlank() ? null : cut(note, 200));
    }

    private static String cut(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }

    /** 이 줄에 분량이 붙은 재료가 있나 */
    private static boolean hasAmount(String line) {
        if (isSentence(line)) return false;
        for (String s : split(line)) { Item i = item(s); if (i != null && !i.amount().isEmpty()) return true; }
        return false;
    }

    // ───────── 순서 ─────────
    private static int circled(String s) {
        char c = s.charAt(0);
        return c >= '①' && c <= '⑳' ? c - '①' + 1 : c - '❶' + 1;
    }

    private record Num(int n, String text) {}

    private static Num numbered(String line, boolean bareOk) {
        Matcher m = NUMBERED.matcher(line);
        if (m.matches()) {
            for (int g = 1; g <= 4; g++) if (m.group(g) != null) return new Num(Integer.parseInt(m.group(g)), m.group(6).strip());
            return new Num(circled(m.group(5)), m.group(6).strip());
        }
        Matcher b = NUMBERED_BARE.matcher(line);
        return bareOk && b.matches() && !AMOUNT.matcher(line).lookingAt() ? new Num(Integer.parseInt(b.group(1)), b.group(2).strip()) : null;
    }

    private static final Pattern INLINE_NUM = Pattern.compile("(?<=\\s)(?:([0-9]{1,2})[.)]\\s*(?=\\p{L})|([①-⑳❶-❿])(?!(?:에|의|을|를|과|와|이|가|은|는|로|으로|도|,|~|번|\\))(?:\\s|[①-⑳]|에|는|도))\\s*)");

    /** "1. 썬다 2. 볶는다" · "① … ② …" 처럼 한 줄에 이어 쓴 순서 */
    private static List<String> inline(int first, String text) {
        List<String> out = new ArrayList<>();
        Matcher m = INLINE_NUM.matcher(text);
        int from = 0, want = first + 1;
        while (m.find()) {
            int n = m.group(1) != null ? Integer.parseInt(m.group(1)) : circled(m.group(2));
            if (n != want) continue;
            out.add(text.substring(from, m.start()).strip());
            from = m.end();
            want++;
        }
        out.add(text.substring(from).strip());
        out.removeIf(String::isEmpty);
        return out;
    }

    /** 번호 없는 한 덩어리 글을 문장마다 */
    static List<String> sentences(String s) {
        List<String> out = new ArrayList<>();
        for (String p : s.split("(?<=[가-힣\\p{L})][.!?])\\s+(?=\\p{L}|[0-9])|(?<=。)")) if (!p.isBlank()) out.add(p.strip());
        return out;
    }

    /** 순서 글(여러 줄 가능)을 단계로: 페이지 정보의 순서가 한 덩어리일 때도 쓴다 */
    static List<String> steps(String text) {
        List<String> out = new ArrayList<>();
        for (String l : normalize(text).lines().map(RecipeTextParser::undecorate).filter(x -> !x.isEmpty()).toList()) {
            Num n = numbered(l, false);
            if (n == null) out.addAll(inline(1, l)); else if (!n.text().isEmpty()) out.addAll(inline(n.n(), n.text()));
        }
        if (out.size() == 1 && out.get(0).length() > 40) { List<String> ss = sentences(out.get(0)); if (ss.size() >= 3) return ss; }
        return out;
    }

    private enum Mode { HEAD, ING, STEP, TIP }

    static Parsed parse(String text) {
        String title = null, group = null, pendingSub = null;
        List<String> prose = new ArrayList<>(), steps = new ArrayList<>(), leftover = new ArrayList<>(), chapters = new ArrayList<>();
        List<Item> items = new ArrayList<>();
        Integer servings = null, minutes = null;
        Mode mode = Mode.HEAD;
        String[] lines = normalize(text).split("\n", -1);
        int lastStepHead = -1;
        for (int i = 0; i < lines.length; i++) {
            String h = headText(undecorate(lines[i]));
            int c = h.indexOf(':');
            if (h.length() <= 40 && STEP_HEAD.matcher(h).matches() || c > 0 && c < 20 && STEP_HEAD.matcher(headText(h.substring(0, c))).matches()) lastStepHead = i;
        }
        int at = -1;
        boolean ingHeader = false, numberedStyle = false, blankBefore = false, emptyNumber = false;

        for (String rawLine : lines) {
            at++;
            if (rawLine.isBlank()) { blankBefore = true; continue; }
            boolean blank = blankBefore;
            blankBefore = false;
            boolean bullet = rawLine.strip().matches("^[-*•·▪◦‣✔✓✅○●◆◇■□▶].*");
            String line = undecorate(rawLine);
            if (line.isEmpty() || !LETTER.matcher(line).find()) {
                Num only = line.isEmpty() ? null : numbered(line, false);
                if (only != null && only.text().isEmpty() && mode != Mode.HEAD || line.matches("[0-9]{1,2}") && mode == Mode.STEP) { numberedStyle = true; emptyNumber = true; }
                continue;
            }
            if (DROP.matcher(line).matches()) continue;

            Matcher ts = TIMESTAMP.matcher(line);
            if (ts.matches()) {
                String c = undecorate(ts.group(1));
                if (!c.isEmpty() && !PROMO.matcher(c).find() && !ING_HEAD.matcher(headText(c)).matches()) chapters.add(c);
                continue;
            }

            Matcher lt = LABEL_TITLE.matcher(line);
            if (mode == Mode.HEAD && lt.matches()) { if (title == null) title = lt.group(1).strip(); else { prose.add(0, title); title = lt.group(1).strip(); } continue; }

            // 머리말(줄 전체) 또는 "머리말: 내용" · "재료 계란 3개 …"
            String head = headText(line), rest = "";
            boolean isHead = header(head);
            if (!isHead) {
                int colon = line.indexOf(':');
                Matcher dash = Pattern.compile("^(.{1,16}?)\\s+[-–]\\s+(.+)$").matcher(line);
                if (colon > 0 && colon < 30 && header(headText(line.substring(0, colon)))) { head = headText(line.substring(0, colon)); rest = line.substring(colon + 1).strip(); isHead = true; }
                else if (dash.matches() && header(headText(dash.group(1)))) { head = headText(dash.group(1)); rest = dash.group(2).strip(); isHead = true; }
                else {
                    Matcher inBr = Pattern.compile("^[\\[<【〈《「『]([^\\]>】〉》」』]{1,20})[\\]>】〉》」』]\\s*(.+)$").matcher(line);
                    Matcher sp = Pattern.compile("^((?:주|부)?재료|양념장?)\\s+(.+)$").matcher(line);
                    if (inBr.matches() && header(inBr.group(1).strip())) { head = inBr.group(1).strip(); rest = inBr.group(2).strip(); isHead = true; }
                    else if (sp.matches() && mode != Mode.STEP && !isSentence(line) && items(sp.group(2)).stream().filter(i -> !i.amount().isEmpty()).count() >= 2) { head = sp.group(1); rest = sp.group(2); isHead = true; }
                }
                if (isHead && !rest.isEmpty() && GROUP_HEAD.matcher(head).matches() && !ING_HEAD.matcher(head).matches() && !STEP_HEAD.matcher(head).matches()
                        && (isSentence(rest) || AMOUNT.matcher(rest).matches())) { isHead = false; rest = ""; } // "양념장: 2큰술", "소스: 모두 섞어요"
            }
            if (isHead) {
                Matcher ih = ING_HEAD.matcher(head), sh = STEP_HEAD.matcher(head), gh = GROUP_HEAD.matcher(head);
                if (sh.matches()) {
                    if (sh.group(1) != null && minutes == null) minutes = minutesIn(sh.group(1));
                    mode = Mode.STEP;
                    pendingSub = null;
                    if (!rest.isEmpty()) { Num n = numbered(rest, false); if (n != null) { numberedStyle = true; steps.addAll(inline(n.n(), n.text())); } else { List<String> ss = sentences(rest); steps.addAll(ss); } }
                    continue;
                }
                if (ih.matches()) {
                    if (servings == null) servings = servingsIn(line);
                    mode = Mode.ING; ingHeader = true; group = null;
                    addItems(items, rest, null);
                    continue;
                }
                if (TIP_HEAD.matcher(head).matches()) { if (mode != Mode.HEAD) { mode = Mode.TIP; if (!rest.isEmpty()) leftover.add(rest); continue; } }
                else if (mode == Mode.ING && rest.isEmpty() && !blank && !bracketed(line) && !line.endsWith(":") && head.matches(".*(?:국물|육수|소스|크림|시럽|드레싱|고명|반죽)$")) { addItems(items, line, group); continue; } // 목록 속의 "멸치 육수"는 재료
                else if (gh.matches() && mode != Mode.STEP || gh.matches() && !rest.isEmpty() && hasAmount(rest)) {
                    if (mode != Mode.HEAD || !rest.isEmpty() || bracketed(line) || title != null) {
                        group = (gh.group(1) != null ? gh.group(1) : gh.group(4)).strip();
                        mode = Mode.ING; ingHeader = true;
                        addItems(items, rest, group);
                        continue;
                    }
                }
            }

            // 인분 · 시간만 적힌 줄
            if (mode != Mode.STEP && META_WORD.matcher(line).replaceAll("").isBlank() && (servingsIn(line) != null || minutesIn(line) != null)) {
                if (servings == null) servings = servingsIn(line);
                if (minutes == null) minutes = minutesIn(line);
                continue;
            }

            switch (mode) {
                case HEAD -> {
                    Num n = numbered(line, false);
                    if (title == null && !PROMO.matcher(line).find() && !((SENTENCE_END.matcher(line).find() || endsNda(line)) && line.length() > 12) && !(hasAmount(line) && line.length() < 40 && endsWithAmount(line)) && line.length() <= 80 && n == null) { title = line; break; }
                    if (n != null && isSentence(n.text())) { mode = Mode.STEP; numberedStyle = true; steps.addAll(inline(n.n(), n.text())); break; }
                    if (line.length() < 80 && hasAmount(line)) { mode = Mode.ING; addItems(items, line, null); break; }
                    prose.add(line);
                }
                case ING -> {
                    Num n = numbered(line, false);
                    String body = n != null ? n.text() : line;
                    if (isSentence(body) && !(bullet && hasAmount(body))) {
                        if (PROMO.matcher(body).find()) break;
                        if (body.startsWith("*") || body.startsWith("※")) { leftover.add(body); break; }
                        if (ingHeader && at < lastStepHead) { // '만드는 법'이 뒤에 따로 있으면 아직 재료 칸이다
                            List<Item> got = items(body);
                            if (n == null && body.length() < 60 && !got.isEmpty() && got.stream().allMatch(i -> !i.amount().isEmpty())) addItems(items, body, group); else leftover.add(line);
                            break;
                        }
                        mode = Mode.STEP; numberedStyle = n != null;
                        steps.addAll(n != null ? inline(n.n(), body) : List.of(body));
                    } else if (bracketed(line) && !AMOUNT.matcher(line).find()) group = head;
                    else if (PROMO.matcher(body).find()) { /* 인사말 */ }
                    else addItems(items, body, group);
                }
                case STEP -> {
                    Num n = numbered(line, true);
                    if (n != null && n.text().isEmpty()) { numberedStyle = true; emptyNumber = true; break; }
                    if (n != null) {
                        numberedStyle = true; emptyNumber = false;
                        List<String> more = inline(n.n(), n.text());
                        if (pendingSub != null && !more.isEmpty()) { more.set(0, pendingSub + ": " + more.get(0)); pendingSub = null; }
                        steps.addAll(more);
                        break;
                    }
                    if (PROMO.matcher(line).find() && !emptyNumber) break;
                    if (bracketed(line)) { pendingSub = head; break; }
                    if (emptyNumber || steps.isEmpty()) { steps.add(line); emptyNumber = false; break; }
                    String last = steps.get(steps.size() - 1);
                    if (numberedStyle) {
                        if (blank && !isSentence(line)) leftover.add(line);
                        else if (blank && complete(last) && line.matches("^(?:문의|협찬|광고|제공|출처|저작권|댓글|다음).*")) leftover.add(line);
                        else steps.set(steps.size() - 1, last + " " + line);
                    } else if (!blank && !bullet && !complete(last)) steps.set(steps.size() - 1, last + " " + line);
                    else steps.add(pendingSub != null ? pendingSub + ": " + line : line);
                    pendingSub = null;
                }
                case TIP -> { if (!PROMO.matcher(line).find()) leftover.add(line); }
            }
        }

        if (steps.size() == 1 && steps.get(0).length() > 60) { List<String> ss = sentences(steps.get(0)); if (ss.size() >= 3) steps = new ArrayList<>(ss); }
        if (steps.isEmpty()) steps.addAll(chapters); else leftover.addAll(chapters);
        // 이름이 없으면 소개 문장("오늘은 ○○을 만들어 …")에서만 찾는다. 그래도 없으면 비운다
        if (title == null) for (String s : prose) { Matcher m = SAID.matcher(s); if (m.find()) { title = m.group(1).strip(); break; } }
        if (title != null) title = cleanTitle(title);
        String summary = null;
        for (String s : prose) {
            if (servings == null) servings = servingsIn(s);
            if (minutes == null && s.matches(".*(?:시간|소요|time).*")) minutes = minutesIn(s);
            if (summary == null && !PROMO.matcher(s).find() && s.length() <= 300) summary = s;
            else if (!PROMO.matcher(s).find()) leftover.add(s);
        }
        if (servings == null && title != null) servings = servingsIn(title);
        return new Parsed(title == null ? "" : title, summary, servings, minutes, items, steps, leftover);
    }

    private static final Pattern SAID = Pattern.compile("(?:오늘은|이번에는|이번엔)\\s*(?:[가-힣]+\\s?(?:한|는|운)\\s)?([가-힣][가-힣 ]{1,14}?)(?:을|를)\\s*(?:만들|해\\s?볼|요리|준비|소개)");

    private static String cleanTitle(String t) {
        String s = t.replaceAll("(?:\\s*#[^\\s#]+)+\\s*$", "").strip();
        String cut = s.replaceFirst("\\s+(?:만드는\\s?(?:법|방법)|만들기)$", "").strip();
        if (cut.length() >= 2) s = cut;
        return cut(s, 160);
    }

    private static boolean header(String h) {
        return !h.isEmpty() && h.length() <= 40 && (ING_HEAD.matcher(h).matches() || STEP_HEAD.matcher(h).matches() || TIP_HEAD.matcher(h).matches() || GROUP_HEAD.matcher(h).matches());
    }

    static List<Item> items(String line) {
        List<Item> out = new ArrayList<>();
        for (String s : split(line)) { Item i = item(s); if (i != null) out.add(i); }
        return out;
    }

    /** 묶음 이름(양념장 …)은 메모로 남긴다 */
    private static void addItems(List<Item> to, String line, String group) {
        if (line == null || line.isBlank()) return;
        for (Item i : items(line)) to.add(group == null ? i : new Item(i.name(), i.amount(), i.note() == null ? group : group + " · " + i.note()));
    }

    static Integer servingsIn(String s) {
        Matcher m = SERVINGS.matcher(s);
        if (!m.find()) return null;
        int v = Integer.parseInt(m.group(1) != null ? m.group(1) : m.group(2));
        return v >= 1 && v <= 50 ? v : null;
    }

    static Integer minutesIn(String s) {
        Matcher m = HOUR_MIN.matcher(s);
        if (!m.find()) return null;
        int v;
        if (m.group(1) != null) v = Integer.parseInt(m.group(1)) * 60 + (m.group(2) != null ? Integer.parseInt(m.group(2)) : m.group(3) != null ? 30 : 0);
        else if (m.group(4) != null) v = Integer.parseInt(m.group(4));
        else if (m.group(5) != null) v = Integer.parseInt(m.group(5)) * 60 + (m.group(6) != null ? Integer.parseInt(m.group(6)) : 0);
        else v = Integer.parseInt(m.group(7));
        return v >= 1 && v <= 10_000 ? v : null;
    }

    private static final Pattern GRAMS = Pattern.compile("(" + N1 + ")(?:\\s?[~\\-–]\\s?" + N1 + ")?\\s?(kg|KG|Kg|㎏|킬로그램|킬로|g|G|그램|グラム|克|ml|mL|ML|㎖|밀리리터|cc|CC|㏄|L|ℓ|리터|oz|lbs?)(?![A-Za-z])");

    /** 분량에 적힌 무게(ml 은 1:1). 범위는 앞 숫자 */
    static Double grams(String amount) {
        Matcher g = GRAMS.matcher(amount);
        if (!g.find()) return null;
        double v = Double.parseDouble(g.group(1).replace(",", ""));
        if (g.start() > 0 && amount.charAt(g.start() - 1) == '/') return null; // 1/2kg 은 아래에서
        return switch (g.group(2).toLowerCase(Locale.ROOT)) {
            case "kg", "㎏", "킬로그램", "킬로", "l", "ℓ", "리터" -> v * 1000;
            case "oz" -> Math.round(v * 283.5) / 10.0;
            case "lb", "lbs" -> Math.round(v * 4536) / 10.0;
            default -> v;
        };
    }
}
