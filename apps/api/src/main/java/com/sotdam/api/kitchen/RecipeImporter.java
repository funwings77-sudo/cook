package com.sotdam.api.kitchen;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * 내 레시피 가져오기.
 *  - URL: schema.org Recipe JSON-LD의 사실 정보(이름·재료·분량·순서·인분·시간)만 읽는다. 사진은 복사하지 않고 원문 링크를 남긴다.
 *    SSRF 방지: http(s)·기본 포트만, 사설·루프백·링크로컬 등 내부 주소로 풀리는 호스트 차단, 리다이렉트도 매번 다시 검사,
 *    연결 5초·전체 10초 제한, 최대 2MB만 읽음.
 *  - TEXT: 규칙 파서(첫 줄 제목, 재료/만드는 법 구역, 번호 매긴 순서, 분량 패턴)
 */
@Component
public class RecipeImporter {
    public record DraftIngredient(String name, String household, Double grams, String note) {}
    public record DraftStep(int order, String text, Integer timerSeconds) {}
    public record Draft(String title, String summary, Integer servings, Integer minutes, String category, String country, String course,
                        List<DraftIngredient> ingredients, List<DraftStep> steps, String coverUrl, String sourceUrl) {}
    public record ImportResult(Draft draft, String source, String engine, List<String> warnings) {}

    static final long MAX_BYTES = 2L * 1024 * 1024;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();

    // ───────── URL ─────────
    public ImportResult fromUrl(String url) {
        URI uri = guard(url);
        String html = null;
        URI current = uri;
        for (int hop = 0; hop <= 3; hop++) {
            HttpResponse<InputStream> res;
            try {
                res = http.send(HttpRequest.newBuilder(current).timeout(Duration.ofSeconds(10))
                        .header("User-Agent", "SotdamRecipeImporter/1.0 (+structured data only)")
                        .header("Accept", "text/html,application/xhtml+xml,application/ld+json;q=0.9").GET().build(),
                        HttpResponse.BodyHandlers.ofInputStream());
            } catch (IOException e) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "FETCH_FAILED", "페이지를 불러오지 못했어요. 주소를 확인해 주세요");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "FETCH_FAILED", "페이지를 불러오지 못했어요");
            }
            int sc = res.statusCode();
            if (sc >= 300 && sc < 400) {
                try { res.body().close(); } catch (IOException ignored) {}
                String loc = res.headers().firstValue("Location").orElse(null);
                if (loc == null || hop == 3) break;
                current = guard(current.resolve(loc).toString());
                continue;
            }
            if (sc / 100 != 2) {
                try { res.body().close(); } catch (IOException ignored) {}
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "FETCH_FAILED", "페이지를 불러오지 못했어요(응답 " + sc + ")");
            }
            html = readCapped(res);
            break;
        }
        if (html == null) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "FETCH_FAILED", "페이지를 불러오지 못했어요(이동이 너무 많아요)");
        Draft d = parseJsonLd(html, current.toString());
        if (d == null) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "NO_STRUCTURED_DATA",
                "이 페이지에서 레시피 구조화 데이터를 찾지 못했어요. 레시피 글을 복사해서 '글 붙여넣기'로 가져와 주세요");
        List<String> warnings = new ArrayList<>(List.of("사진은 가져오지 않아요. 원문 링크를 함께 저장해요", "개인용으로만 저장돼요(공개·판매 불가)"));
        if (d.ingredients().isEmpty()) warnings.add("재료를 찾지 못했어요. 직접 적어 주세요");
        if (d.steps().isEmpty()) warnings.add("만드는 순서를 찾지 못했어요. 직접 적어 주세요");
        return new ImportResult(d, "URL", "STRUCTURED_DATA", warnings);
    }

    private static String readCapped(HttpResponse<InputStream> res) {
        try (InputStream in = res.body()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            long total = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > MAX_BYTES) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "TOO_LARGE", "페이지가 너무 커요(2MB까지)");
                out.write(buf, 0, n);
            }
            Charset cs = StandardCharsets.UTF_8;
            Matcher m = Pattern.compile("charset=([A-Za-z0-9_-]+)").matcher(res.headers().firstValue("Content-Type").orElse(""));
            if (m.find()) try { cs = Charset.forName(m.group(1)); } catch (Exception ignored) {}
            return out.toString(cs);
        } catch (IOException e) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "FETCH_FAILED", "페이지를 읽지 못했어요");
        }
    }

    private static ApiException blocked() {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "URL_BLOCKED", "이 주소는 가져올 수 없어요. 공개된 레시피 페이지 주소(http·https)를 넣어 주세요");
    }

    /** SSRF 방지 검사 — 통과하면 URI */
    public static URI guard(String url) {
        if (url == null || url.isBlank() || url.length() > 2000) throw ApiException.invalid("주소를 넣어 주세요");
        URI u;
        try { u = URI.create(url.trim()); } catch (Exception e) { throw ApiException.invalid("주소 형식이 올바르지 않아요"); }
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) throw blocked();
        if (u.getHost() == null || u.getUserInfo() != null) throw blocked();
        int port = u.getPort();
        if (port != -1 && port != 80 && port != 443) throw blocked();
        String host = u.getHost().toLowerCase(Locale.ROOT);
        if (host.equals("localhost") || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) throw blocked();
        InetAddress[] addrs;
        try { addrs = InetAddress.getAllByName(host.startsWith("[") ? host.substring(1, host.length() - 1) : host); }
        catch (UnknownHostException e) { throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "FETCH_FAILED", "주소를 찾을 수 없어요"); }
        for (InetAddress a : addrs) if (isInternal(a)) throw blocked();
        return u;
    }

    public static boolean isInternal(InetAddress a) {
        if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress() || a.isMulticastAddress()) return true;
        byte[] b = a.getAddress();
        if (a instanceof Inet4Address) {
            int b0 = b[0] & 0xff, b1 = b[1] & 0xff;
            return b0 == 0 || b0 >= 240 || (b0 == 100 && b1 >= 64 && b1 <= 127) || (b0 == 192 && b1 == 0 && (b[2] & 0xff) == 0)
                    || (b0 == 198 && (b1 == 18 || b1 == 19)) || (b0 == 192 && b1 == 0 && (b[2] & 0xff) == 2);
        }
        if (a instanceof Inet6Address) {
            if ((b[0] & 0xfe) == 0xfc) return true; // fc00::/7 고유 로컬
            if ((b[0] & 0xff) == 0x00 && (b[1] & 0xff) == 0x64 && (b[2] & 0xff) == 0xff && (b[3] & 0xff) == 0x9b) return true; // 64:ff9b::/96
            boolean v4mapped = true;
            for (int i = 0; i < 10; i++) if (b[i] != 0) { v4mapped = false; break; }
            if (v4mapped && (b[10] & 0xff) == 0xff && (b[11] & 0xff) == 0xff) {
                try { return isInternal(InetAddress.getByAddress(new byte[]{b[12], b[13], b[14], b[15]})); } catch (UnknownHostException e) { return true; }
            }
        }
        return false;
    }

    private static final Pattern LD_JSON = Pattern.compile("<script[^>]*type\\s*=\\s*[\"']?application/ld\\+json[\"']?[^>]*>(.*?)</script>",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);

    /** HTML에서 schema.org Recipe를 찾아 초안으로. 없으면 null */
    public static Draft parseJsonLd(String html, String sourceUrl) {
        Matcher m = LD_JSON.matcher(html);
        while (m.find()) {
            JsonNode root;
            try { root = Json.MAPPER.readTree(m.group(1).trim()); } catch (Exception e) { continue; }
            JsonNode recipe = findRecipe(root, 0);
            if (recipe != null) return toDraft(recipe, sourceUrl);
        }
        return null;
    }

    private static boolean isRecipe(JsonNode n) {
        JsonNode t = n.path("@type");
        if (t.isArray()) { for (JsonNode x : t) if ("Recipe".equalsIgnoreCase(x.asText())) return true; return false; }
        return "Recipe".equalsIgnoreCase(t.asText());
    }

    private static JsonNode findRecipe(JsonNode n, int depth) {
        if (n == null || depth > 6) return null;
        if (n.isArray()) { for (JsonNode x : n) { JsonNode r = findRecipe(x, depth + 1); if (r != null) return r; } return null; }
        if (!n.isObject()) return null;
        if (isRecipe(n)) return n;
        for (String k : List.of("@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item")) {
            JsonNode r = findRecipe(n.get(k), depth + 1);
            if (r != null) return r;
        }
        return null;
    }

    private static Draft toDraft(JsonNode r, String sourceUrl) {
        String title = clean(r.path("name").asText(""));
        if (title.isBlank()) title = "가져온 레시피";
        String summary = clean(r.path("description").asText(""));
        if (summary.length() > 300) summary = summary.substring(0, 300);
        List<DraftIngredient> ings = new ArrayList<>();
        JsonNode list = r.has("recipeIngredient") ? r.get("recipeIngredient") : r.get("ingredients");
        if (list != null) {
            if (list.isArray()) for (JsonNode x : list) { DraftIngredient i = parseIngredient(clean(x.asText(""))); if (i != null) ings.add(i); }
            else for (String line : clean(list.asText("")).split("[\\n,]")) { DraftIngredient i = parseIngredient(line); if (i != null) ings.add(i); }
        }
        List<String> texts = new ArrayList<>();
        collectInstructions(r.get("recipeInstructions"), texts, 0);
        List<DraftStep> steps = new ArrayList<>();
        for (String t : texts) if (!t.isBlank() && steps.size() < 100) steps.add(new DraftStep(steps.size() + 1, t, timerOf(t)));
        Integer minutes = isoMinutes(r.path("totalTime").asText(""));
        if (minutes == null) {
            Integer p = isoMinutes(r.path("prepTime").asText("")), c = isoMinutes(r.path("cookTime").asText(""));
            if (p != null || c != null) minutes = (p == null ? 0 : p) + (c == null ? 0 : c);
        }
        Integer servings = firstInt(r.get("recipeYield"));
        return new Draft(title.length() > 160 ? title.substring(0, 160) : title, summary.isBlank() ? null : summary, servings, minutes,
                guessCategory(title, ings), null, guessCourse(title, ings), ings.size() > 100 ? ings.subList(0, 100) : ings, steps, null, sourceUrl);
    }

    private static void collectInstructions(JsonNode n, List<String> out, int depth) {
        if (n == null || n.isNull() || depth > 5) return;
        if (n.isArray()) { for (JsonNode x : n) collectInstructions(x, out, depth + 1); return; }
        if (n.isObject()) {
            if (n.has("itemListElement")) { collectInstructions(n.get("itemListElement"), out, depth + 1); return; }
            String t = clean(n.path("text").asText(n.path("name").asText("")));
            if (!t.isBlank()) out.add(t);
            return;
        }
        String s = clean(n.asText(""));
        for (String line : s.split("\\n")) {
            String t = line.replaceFirst("^\\s*[0-9]+[.)]\\s*", "").trim();
            if (!t.isEmpty()) out.add(t);
        }
    }

    private static Integer firstInt(JsonNode n) {
        if (n == null || n.isNull()) return null;
        if (n.isArray()) { for (JsonNode x : n) { Integer v = firstInt(x); if (v != null) return v; } return null; }
        if (n.isNumber()) return n.asInt();
        Matcher m = Pattern.compile("([0-9]+)").matcher(n.asText(""));
        if (!m.find()) return null;
        int v = Integer.parseInt(m.group(1));
        return v >= 1 && v <= 100 ? v : null;
    }

    static Integer isoMinutes(String s) {
        if (s == null || s.isBlank()) return null;
        Matcher m = Pattern.compile("^P(?:([0-9]+)D)?(?:T(?:([0-9]+)H)?(?:([0-9]+)M)?(?:([0-9]+)S)?)?$").matcher(s.trim().toUpperCase(Locale.ROOT));
        if (!m.matches()) return null;
        int d = m.group(1) == null ? 0 : Integer.parseInt(m.group(1)), h = m.group(2) == null ? 0 : Integer.parseInt(m.group(2));
        int min = m.group(3) == null ? 0 : Integer.parseInt(m.group(3));
        int total = d * 1440 + h * 60 + min;
        return total == 0 ? null : total;
    }

    /** 태그 제거 + 자주 쓰는 HTML 엔티티 풀기 */
    static String clean(String s) {
        if (s == null) return "";
        String t = s.replaceAll("(?i)<br\\s*/?>", "\n").replaceAll("<[^>]+>", " ");
        t = t.replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&#x27;", "'");
        Matcher m = Pattern.compile("&#([0-9]{2,6});").matcher(t);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            int cp = Integer.parseInt(m.group(1));
            m.appendReplacement(sb, Matcher.quoteReplacement(Character.isValidCodePoint(cp) ? new String(Character.toChars(cp)) : ""));
        }
        m.appendTail(sb);
        return sb.toString().replaceAll("[ \\t\\x0B\\f\\r]+", " ").replaceAll(" *\\n *", "\n").trim();
    }

    // ───────── 분량 패턴 ─────────
    private static final String UNITS = "밥숟가락|큰술|작은술|숟가락|티스푼|스푼|공기|컵|개|알|모|대|줌|꼬집|장|쪽|톨|마리|봉지|봉|팩|캔|병|조각|kg|g|ml|mL|L|l|cc|tbsp|tsp|cups|cup|oz|lb|T|t";
    private static final Pattern GRAMS = Pattern.compile("([0-9]+(?:\\.[0-9]+)?)\\s*(kg|g|ml|mL|cc)(?![a-zA-Z])");
    private static final Pattern AMOUNT_START = Pattern.compile("([0-9]|약간|적당량|조금|한\\s?줌|반\\s?(개|컵|큰술|모|대)|약\\s?[0-9])");
    private static final Pattern LEADING_AMOUNT = Pattern.compile("^([0-9]+(?:[.,/][0-9]+)?(?:\\s*-\\s*[0-9]+)?\\s*(?:" + UNITS + ")?\\.?)\\s+(.+)$");

    /** "밥 2공기", "밥: 2공기", "2 cups flour", "소금 약간" → 재료 */
    public static DraftIngredient parseIngredient(String raw) {
        if (raw == null) return null;
        String line = raw.replaceFirst("^\\s*[-*•·▪◦‣]+\\s*", "").replaceFirst("^\\s*[0-9]+[.)]\\s+(?=[가-힣a-zA-Z])", "").trim();
        if (line.isEmpty() || line.length() > 200) return null;
        String name, household;
        String[] colon = line.split("\\s*[:：]\\s*|\\t+|\\s+-\\s+", 2);
        if (colon.length == 2 && !colon[0].isBlank() && !colon[1].isBlank()) { name = colon[0].trim(); household = colon[1].trim(); }
        else {
            Matcher lead = LEADING_AMOUNT.matcher(line);
            Matcher m = AMOUNT_START.matcher(line);
            if (Character.isDigit(line.charAt(0)) && lead.matches()) { household = lead.group(1).trim(); name = lead.group(2).trim(); }
            else if (m.find() && m.start() > 0) { name = line.substring(0, m.start()).trim(); household = line.substring(m.start()).trim(); }
            else { name = line; household = ""; }
        }
        String note = null;
        Matcher paren = Pattern.compile("\\(([^)]*)\\)").matcher(name);
        if (paren.find()) { note = paren.group(1).trim(); name = name.replace(paren.group(0), "").trim(); }
        if (name.isEmpty()) return null;
        Double grams = null;
        Matcher g = GRAMS.matcher(household);
        if (g.find()) {
            double v = Double.parseDouble(g.group(1));
            grams = g.group(2).equals("kg") ? v * 1000 : v;
        }
        return new DraftIngredient(name.length() > 80 ? name.substring(0, 80) : name, household.isBlank() ? "적당량" : household, grams,
                note == null || note.isBlank() ? null : note);
    }

    public static Integer timerOf(String text) {
        Matcher h = Pattern.compile("([0-9]+)\\s*시간").matcher(text);
        Matcher m = Pattern.compile("([0-9]+)\\s*분(?!의)").matcher(text);
        Matcher s = Pattern.compile("([0-9]+)\\s*초").matcher(text);
        Matcher en = Pattern.compile("([0-9]+)\\s*(minutes|minute|mins|min)\\b", Pattern.CASE_INSENSITIVE).matcher(text);
        int sec = 0;
        if (h.find()) sec += Integer.parseInt(h.group(1)) * 3600;
        if (m.find()) sec += Integer.parseInt(m.group(1)) * 60;
        else if (en.find()) sec += Integer.parseInt(en.group(1)) * 60;
        if (s.find()) sec += Integer.parseInt(s.group(1));
        return sec > 0 && sec <= 7 * 86400 ? sec : null;
    }

    /** 식단 역할(밥·국·반찬…) 추정 — 공개 레시피와 같은 규칙. 제목이 없으면 비운다(사용자가 고른다) */
    static String guessCourse(String title, List<DraftIngredient> ings) {
        if (title == null || title.isBlank()) return null;
        return com.sotdam.api.discovery.RecipeDerivation.inferCourse(title, guessCategory(title, ings), false, List.of());
    }

    public static String guessCategory(String title, List<DraftIngredient> ings) {
        String all = (title + " " + String.join(" ", ings.stream().map(DraftIngredient::name).toList())).toLowerCase(Locale.ROOT);
        if (all.contains("누룩") || all.contains("막걸리") || all.contains("발효") || all.contains("콤부차")) return "FERMENTATION";
        if (all.contains("강력분") || all.contains("박력분") || all.contains("이스트") || all.contains("베이킹") || all.contains("flour") || all.contains("yeast")) return "BAKING";
        return "COOKING";
    }

    // ───────── TEXT ─────────
    private static final Pattern ING_HEADER = Pattern.compile("^\\s*[\\[【<(#]*\\s*(재료|주재료|부재료|양념|양념장|소스|ingredients?)\\s*[\\]】>)]*\\s*(?:\\(([^)]*)\\))?\\s*[:：]?\\s*(.*)$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern STEP_HEADER = Pattern.compile("^\\s*[\\[【<(#]*\\s*(만드는\\s*법|만드는\\s*방법|조리\\s*법|조리\\s*순서|조리\\s*방법|요리\\s*순서|순서|방법|steps?|directions?|instructions?|method)\\s*[\\]】>)]*\\s*[:：]?\\s*$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern NUMBERED = Pattern.compile("^\\s*(?:(?:step\\s*)?[0-9]{1,2}\\s*[.)．:]|[\\u2460-\\u2473]|[0-9]{1,2}\\s+(?=[가-힣]))\\s*(.+)$", Pattern.CASE_INSENSITIVE);

    public ImportResult fromText(String text) {
        if (text == null || text.isBlank()) throw ApiException.invalid("레시피 글을 붙여 넣어 주세요");
        if (text.length() > 20_000) throw ApiException.invalid("글은 2만 자까지 가져올 수 있어요");
        List<String> lines = text.replace("\r", "").lines().map(String::strip).toList();
        String title = null;
        List<DraftIngredient> ings = new ArrayList<>();
        List<String> stepTexts = new ArrayList<>();
        List<String> header = new ArrayList<>();
        String mode = "HEAD";
        for (String line : lines) {
            if (line.isEmpty()) continue;
            Matcher ih = ING_HEADER.matcher(line);
            if (ih.matches() && (ih.group(3) == null || ih.group(3).isBlank() || line.contains(":") || line.contains("："))) {
                mode = "ING";
                if (ih.group(2) != null) header.add(ih.group(2));
                String rest = ih.group(3);
                if (rest != null && !rest.isBlank()) for (String part : rest.split("[,，]")) { DraftIngredient d = parseIngredient(part); if (d != null) ings.add(d); }
                continue;
            }
            if (STEP_HEADER.matcher(line).matches()) { mode = "STEP"; continue; }
            if (title == null) { title = line.replaceFirst("^#+\\s*", "").trim(); continue; }
            Matcher num = NUMBERED.matcher(line);
            switch (mode) {
                case "ING" -> {
                    if (num.matches() && !AMOUNT_START.matcher(num.group(1)).lookingAt() && stepLike(num.group(1))) { mode = "STEP"; stepTexts.add(num.group(1).trim()); }
                    else for (String part : line.split("[,，]")) { DraftIngredient d = parseIngredient(part); if (d != null) ings.add(d); }
                }
                case "STEP" -> stepTexts.add(num.matches() ? num.group(1).trim() : line.replaceFirst("^[-*•]\\s*", ""));
                default -> {
                    if (num.matches() && stepLike(num.group(1))) stepTexts.add(num.group(1).trim());
                    else if (AMOUNT_START.matcher(line).find() && line.length() < 60 && !line.endsWith("요.") && !line.endsWith("다.")) {
                        if (Pattern.compile("[0-9]+\\s*인분|[0-9]+\\s*분\\s*(?:소요|걸려|완성)?$|조리\\s*시간").matcher(line).find() && ings.isEmpty()) header.add(line);
                        else for (String part : line.split("[,，]")) { DraftIngredient d = parseIngredient(part); if (d != null) ings.add(d); }
                    } else header.add(line);
                }
            }
        }
        if (title == null) throw ApiException.invalid("레시피 글을 붙여 넣어 주세요");
        String head = String.join(" ", header) + " " + title;
        Integer servings = null, minutes = null;
        Matcher sv = Pattern.compile("([0-9]+)\\s*인분").matcher(text);
        if (sv.find()) servings = Math.min(50, Math.max(1, Integer.parseInt(sv.group(1))));
        Matcher hm = Pattern.compile("([0-9]+)\\s*시간(?:\\s*([0-9]+)\\s*분)?").matcher(head);
        Matcher mm = Pattern.compile("([0-9]+)\\s*분").matcher(head);
        if (hm.find()) minutes = Integer.parseInt(hm.group(1)) * 60 + (hm.group(2) == null ? 0 : Integer.parseInt(hm.group(2)));
        else if (mm.find()) minutes = Integer.parseInt(mm.group(1));
        if (minutes == null) {
            int sum = 0;
            for (String s : stepTexts) { Integer t = timerOf(s); if (t != null) sum += t / 60; }
            if (sum > 0) minutes = sum;
        }
        List<DraftStep> steps = new ArrayList<>();
        for (String s : stepTexts) if (steps.size() < 100) steps.add(new DraftStep(steps.size() + 1, s.length() > 1000 ? s.substring(0, 1000) : s, timerOf(s)));
        String summary = header.stream().filter(h -> !Pattern.compile("[0-9]+\\s*(인분|분|시간)").matcher(h).find()).findFirst().orElse(null);
        List<String> warnings = new ArrayList<>(List.of("개인용으로만 저장돼요(공개·판매 불가)"));
        if (ings.isEmpty()) warnings.add("재료를 찾지 못했어요. '재료' 줄 아래에 한 줄에 하나씩 적으면 잘 읽어요");
        if (steps.isEmpty()) warnings.add("만드는 순서를 찾지 못했어요. '1.' '2.'처럼 번호를 붙여 주세요");
        if (title.length() > 160) title = title.substring(0, 160);
        return new ImportResult(new Draft(title, summary == null || summary.length() > 300 ? null : summary, servings, minutes,
                guessCategory(title, ings), null, guessCourse(title, ings), ings.size() > 100 ? ings.subList(0, 100) : ings, steps, null, null), "TEXT", "RULES", warnings);
    }

    /** "1. 대파를 썰어요"처럼 문장이면 순서, "1. 밥 2공기"처럼 짧은 재료 줄이면 아님 */
    private static boolean stepLike(String s) {
        return s.length() >= 12 || s.endsWith("요") || s.endsWith("요.") || s.endsWith("다.") || s.endsWith("다") || s.matches("(?i).*\\b(add|mix|bake|cook|stir|heat|boil)\\b.*");
    }
}
