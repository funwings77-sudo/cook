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
    /** leftover: 이름 · 재료 · 순서 어디에도 넣지 못한 줄(버리지 않고 보여 준다) */
    public record ImportResult(Draft draft, String source, String engine, List<String> warnings, List<String> leftover) {
        public ImportResult(Draft draft, String source, String engine, List<String> warnings) { this(draft, source, engine, warnings, List.of()); }
    }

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
        if (d == null || d.ingredients().isEmpty() || d.steps().isEmpty()) {
            Draft md = parseMicrodata(html, current.toString());
            if (md != null && (d == null || md.ingredients().size() + md.steps().size() > d.ingredients().size() + d.steps().size())) d = md;
        }
        if (d == null) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "NO_STRUCTURED_DATA",
                "이 페이지에서 레시피 구조화 데이터를 찾지 못했어요. 레시피 글을 복사해서 '글 붙여넣기'로 가져와 주세요");
        List<String> warnings = new ArrayList<>(List.of("사진은 가져오지 않아요. 원문 링크를 함께 저장해요", "개인용으로만 저장돼요(공개·판매 불가)"));
        addGaps(warnings, d.title(), d.ingredients(), d.steps());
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
            return decode(out.toByteArray(), res.headers().firstValue("Content-Type").orElse(""));
        } catch (IOException e) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "FETCH_FAILED", "페이지를 읽지 못했어요");
        }
    }

    private static final Pattern CHARSET = Pattern.compile("charset\\s*=\\s*[\"']?\\s*([A-Za-z0-9_-]+)", Pattern.CASE_INSENSITIVE);

    /** 글자 집합: 응답 머리말 → 문서의 meta → UTF-8. 오래된 한국 사이트의 EUC-KR 도 읽는다 */
    static String decode(byte[] body, String contentType) {
        Matcher m = CHARSET.matcher(contentType);
        boolean found = m.find();
        if (!found) { m = CHARSET.matcher(new String(body, 0, Math.min(body.length, 4096), StandardCharsets.ISO_8859_1)); found = m.find(); }
        Charset cs = StandardCharsets.UTF_8;
        if (found) try { cs = Charset.forName(m.group(1).toLowerCase(Locale.ROOT).matches("euc-kr|ks_c_5601-1987|ksc5601") ? "MS949" : m.group(1)); } catch (Exception ignored) { /* 모르는 이름 — UTF-8 */ }
        return new String(body, cs);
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
            String raw = m.group(1).trim().replaceFirst("^(?:<!--|//\\s*<!\\[CDATA\\[|<!\\[CDATA\\[)", "").replaceFirst("(?:-->|//\\s*]]>|]]>)$", "");
            // 글 속 줄바꿈을 그대로 넣거나 끝에 쉼표를 남긴 페이지도 읽는다
            try { root = Json.MAPPER.readTree(raw); }
            catch (Exception e) { try { root = Json.MAPPER.readTree(raw.replaceAll("[\\x00-\\x1F]", " ").replaceAll(",\\s*([}\\]])", "$1")); } catch (Exception e2) { continue; } }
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
        String title = oneLine(clean(r.path("name").asText(r.path("headline").asText(""))));
        String summary = clean(r.path("description").asText(""));
        if (summary.length() > 300) summary = summary.substring(0, 300);
        List<DraftIngredient> ings = new ArrayList<>();
        JsonNode list = r.has("recipeIngredient") ? r.get("recipeIngredient") : r.get("ingredients");
        if (list != null) {
            if (list.isArray()) for (JsonNode x : list) { DraftIngredient i = parseIngredient(oneLine(clean(x.isObject() ? x.path("name").asText("") : x.asText("")))); if (i != null) ings.add(i); }
            else for (String line : clean(list.asText("")).split("\\n")) for (String one : RecipeTextParser.split(line)) { DraftIngredient i = parseIngredient(one); if (i != null) ings.add(i); }
        }
        List<String> texts = new ArrayList<>();
        collectInstructions(r.get("recipeInstructions"), texts, 0);
        List<DraftStep> steps = new ArrayList<>();
        if (texts.size() == 1) texts = RecipeTextParser.steps(texts.get(0));
        for (String t : texts) if (!t.isBlank() && steps.size() < MAX_ROWS) steps.add(new DraftStep(steps.size() + 1, t.length() > 1000 ? t.substring(0, 1000) : t, timerOf(t)));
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
            String t = oneLine(clean(n.path("text").asText("")));
            if (t.isBlank()) t = oneLine(clean(n.path("name").asText("")));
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
        Matcher m = Pattern.compile("([0-9]{1,4})").matcher(n.asText(""));
        if (!m.find()) return null;
        int v = Integer.parseInt(m.group(1));
        return v >= 1 && v <= 100 ? v : null;
    }

    static Integer isoMinutes(String s) {
        if (s == null || s.isBlank()) return null;
        // P0Y0M0DT1H30M0.0S · PT90M · PT1.5H · "45 minutes"
        Matcher m = Pattern.compile("^P(?:0+Y)?(?:0+M)?(?:0+W)?(?:([0-9]{1,3})D)?(?:T(?:([0-9]{1,4}(?:\\.[0-9]+)?)H)?(?:([0-9]{1,5}(?:\\.[0-9]+)?)M)?(?:[0-9.]+S)?)?$").matcher(s.trim().toUpperCase(Locale.ROOT));
        if (!m.matches()) return RecipeTextParser.minutesIn(s);
        double total = (m.group(1) == null ? 0 : Integer.parseInt(m.group(1)) * 1440) + (m.group(2) == null ? 0 : Double.parseDouble(m.group(2)) * 60)
                + (m.group(3) == null ? 0 : Double.parseDouble(m.group(3)));
        int v = (int) Math.round(total);
        return v < 1 || v > 10_000 ? null : v;
    }

    private static String oneLine(String s) { return s.replaceAll("\\s*\\n\\s*", " ").trim(); }

    // ───────── 마이크로데이터(itemprop) ─────────
    private static final Pattern ITEM_RECIPE = Pattern.compile("<[a-z0-9]+[^>]*itemtype\\s*=\\s*[\"']?https?://schema\\.org/Recipe[\"'\\s>]", Pattern.CASE_INSENSITIVE);
    private static final Pattern ITEMPROP = Pattern.compile("<([a-z0-9]+)([^>]*?\\sitemprop\\s*=\\s*[\"']?([A-Za-z ]+)[\"']?[^>]*)>", Pattern.CASE_INSENSITIVE);

    /** JSON-LD 대신 HTML 에 schema.org 표시(itemprop)를 한 페이지. 표시가 없는 본문은 읽지 않는다 */
    public static Draft parseMicrodata(String html, String sourceUrl) {
        Matcher at = ITEM_RECIPE.matcher(html);
        if (!at.find()) return null;
        String h = html.substring(at.start());
        String title = "", summary = "";
        Integer servings = null, total = null, prep = null, cook = null;
        List<DraftIngredient> ings = new ArrayList<>();
        List<String> texts = new ArrayList<>();
        Matcher m = ITEMPROP.matcher(h);
        while (m.find()) {
            String prop = m.group(3).trim(), attrs = m.group(2);
            String value = attr(attrs, "content");
            if (value == null) value = attr(attrs, "datetime");
            if (value == null) value = inner(h, m.group(1), m.end());
            switch (prop) {
                case "name" -> { if (title.isBlank()) title = oneLine(clean(value)); }
                case "description" -> { if (summary.isBlank()) summary = oneLine(clean(value)); }
                case "recipeYield" -> { if (servings == null) servings = firstInt(Json.MAPPER.valueToTree(clean(value))); }
                case "totalTime" -> total = isoMinutes(clean(value));
                case "prepTime" -> prep = isoMinutes(clean(value));
                case "cookTime" -> cook = isoMinutes(clean(value));
                case "recipeIngredient", "ingredients" -> { DraftIngredient i = parseIngredient(oneLine(clean(value))); if (i != null && ings.size() < MAX_ROWS) ings.add(i); }
                case "recipeInstructions" -> texts.addAll(RecipeTextParser.steps(clean(value.replaceAll("(?i)</(?:li|p|div)>", "\n"))));
                default -> { }
            }
        }
        if (ings.isEmpty() && texts.isEmpty()) return null;
        List<DraftStep> steps = new ArrayList<>();
        for (String t : texts) if (steps.size() < MAX_ROWS) steps.add(new DraftStep(steps.size() + 1, t.length() > 1000 ? t.substring(0, 1000) : t, timerOf(t)));
        Integer minutes = total != null ? total : prep == null && cook == null ? null : Integer.valueOf((prep == null ? 0 : prep) + (cook == null ? 0 : cook));
        if (title.length() > 160) title = title.substring(0, 160);
        return new Draft(title, summary.isBlank() ? null : summary.length() > 300 ? summary.substring(0, 300) : summary, servings, minutes,
                guessCategory(title, ings), null, guessCourse(title, ings), ings, steps, null, sourceUrl);
    }

    private static String attr(String attrs, String name) {
        Matcher m = Pattern.compile("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", Pattern.CASE_INSENSITIVE).matcher(attrs);
        return m.find() ? (m.group(1) != null ? m.group(1) : m.group(2)) : null;
    }

    /** 여는 태그 뒤부터 짝이 맞는 닫는 태그까지 */
    private static String inner(String h, String tag, int from) {
        Matcher m = Pattern.compile("<(/?)" + tag + "(?=[\\s>/])", Pattern.CASE_INSENSITIVE).matcher(h);
        int depth = 1, limit = Math.min(h.length(), from + 60_000);
        m.region(from, limit);
        while (m.find()) { depth += m.group(1).isEmpty() ? 1 : -1; if (depth == 0) return h.substring(from, m.start()); }
        return h.substring(from, Math.min(limit, from + 500));
    }

    /** 태그 제거 + 자주 쓰는 HTML 엔티티 풀기 */
    static String clean(String s) {
        if (s == null) return "";
        String t = s.replaceAll("(?i)<br\\s*/?>", "\n").replaceAll("<[^>]+>", " ");
        for (int i = 0; i < 2 && t.indexOf('&') >= 0; i++) t = org.springframework.web.util.HtmlUtils.htmlUnescape(t.replace("&apos;", "'").replace("&frasl;", "/")); // &amp;frac12; 처럼 두 번 싼 것도
        t = t.replaceAll("<[^>]{1,200}>", " ");
        return t.replace('\u00A0', ' ').replaceAll("[ \\t\\x0B\\f\\r]+", " ").replaceAll(" *\\n *", "\n").trim();
    }

    /** "밥 2공기", "밥: 2공기", "2 cups flour", "소금 약간" → 재료. 분량이 없으면 빈칸(지어내지 않는다) */
    public static DraftIngredient parseIngredient(String raw) { return toIngredient(RecipeTextParser.item(raw)); }

    /** 분량 글에 적힌 무게(g · ml). 없으면 null */
    public static Double gramsOf(String household) { return household == null ? null : RecipeTextParser.grams(household); }

    private static DraftIngredient toIngredient(RecipeTextParser.Item i) {
        return i == null ? null : new DraftIngredient(i.name(), i.amount(), RecipeTextParser.grams(i.amount()), i.note());
    }

    private static final Pattern T_HOUR = Pattern.compile("([0-9]{1,3})\\s*시간(\\s*반)?|(한|두|세|네)\\s*시간(\\s*반)?");
    private static final Pattern T_MIN = Pattern.compile("([0-9]{1,4})\\s*분(?!의|량|할|도|말)");
    private static final Pattern T_SEC = Pattern.compile("([0-9]{1,4})\\s*초(?!기|록|밥|장)");
    private static final Pattern T_EN_HOUR = Pattern.compile("([0-9]{1,3})\\s*(?:hours?|hrs?)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern T_EN_MIN = Pattern.compile("([0-9]{1,4})\\s*(?:minutes?|mins?)\\b", Pattern.CASE_INSENSITIVE);

    public static Integer timerOf(String text) {
        int sec = 0;
        Matcher h = T_HOUR.matcher(text), m = T_MIN.matcher(text), s = T_SEC.matcher(text), eh = T_EN_HOUR.matcher(text), en = T_EN_MIN.matcher(text);
        if (h.find()) {
            sec += (h.group(1) != null ? Integer.parseInt(h.group(1)) : "한두세네".indexOf(h.group(3)) + 1) * 3600;
            if (h.group(2) != null || h.group(4) != null) sec += 1800;
        } else if (eh.find()) sec += Integer.parseInt(eh.group(1)) * 3600;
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
    /** 저장할 수 있는 재료 · 순서 수 */
    static final int MAX_ROWS = 100;

    public ImportResult fromText(String text) {
        if (text == null || text.isBlank()) throw ApiException.invalid("레시피 글을 붙여 넣어 주세요");
        if (text.length() > 20_000) throw ApiException.invalid("글은 2만 자까지 가져올 수 있어요");
        RecipeTextParser.Parsed p = RecipeTextParser.parse(text);
        List<String> leftover = new ArrayList<>(p.leftover());
        List<DraftIngredient> ings = new ArrayList<>();
        for (RecipeTextParser.Item i : p.items()) {
            if (ings.size() < MAX_ROWS) ings.add(toIngredient(i)); else leftover.add((i.name() + " " + i.amount()).strip());
        }
        List<DraftStep> steps = new ArrayList<>();
        for (String s : p.steps()) {
            if (steps.size() < MAX_ROWS) steps.add(new DraftStep(steps.size() + 1, s.length() > 1000 ? s.substring(0, 1000) : s, timerOf(s))); else leftover.add(s);
            if (s.length() > 1000) leftover.add(s.substring(1000));
        }
        List<String> warnings = new ArrayList<>();
        warnings.add("개인용으로만 저장돼요(공개·판매 불가)");
        Integer minutes = p.minutes();
        if (minutes == null) {
            int sum = 0;
            for (DraftStep s : steps) if (s.timerSeconds() != null) sum += s.timerSeconds() / 60;
            if (sum > 0 && sum <= 10_000) { minutes = sum; warnings.add("전체 시간이 적혀 있지 않아 순서에 적힌 시간을 더했어요"); }
        }
        addGaps(warnings, p.title(), ings, steps);
        return new ImportResult(new Draft(p.title(), p.summary(), p.servings(), minutes, guessCategory(p.title(), ings), null, guessCourse(p.title(), ings),
                ings, steps, null, null), "TEXT", "RULES", warnings, leftover);
    }

    /** 비어 있는 곳을 알려 준다 */
    private static void addGaps(List<String> warnings, String title, List<DraftIngredient> ings, List<DraftStep> steps) {
        if (title.isBlank()) warnings.add("요리 이름을 찾지 못했어요. 이름을 적어 주세요");
        if (ings.isEmpty()) warnings.add("재료를 찾지 못했어요. '재료' 줄 아래에 한 줄에 하나씩 적으면 잘 읽어요");
        else if (ings.stream().anyMatch(i -> i.household().isBlank())) warnings.add("분량이 적혀 있지 않은 재료는 빈칸으로 뒀어요");
        if (steps.isEmpty()) warnings.add("만드는 순서를 찾지 못했어요. '1.' '2.'처럼 번호를 붙여 주세요");
    }
}
