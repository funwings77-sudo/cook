package com.sotdam.api.extract;

import com.sotdam.api.ai.ClaudeClient;
import com.sotdam.api.common.Json;
import com.sotdam.api.kitchen.RecipeImporter;
import com.sotdam.api.upload.StorageService;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * 영상 링크의 공개 정보(제목 · 설명란 또는 캡션 · 대표 이미지)를 플랫폼이 공개한 방법으로만 읽는다. 영상 · 자막은 내려받지 않는다.
 *  - 유튜브: 키(YOUTUBE_API_KEY)가 있으면 Data API(제목 · 설명란 · 길이), 없으면 oEmbed(제목 · 대표 이미지만)
 *  - 틱톡: oEmbed(캡션 · 대표 이미지)
 *  - 인스타그램: 토큰(META_OEMBED_TOKEN)이 있을 때만 oEmbed(캡션)
 * 부르는 곳은 정해진 주소뿐이고, 대표 이미지는 플랫폼 이미지 서버에서만 받는다(SSRF 검사 · 5MB · 형식 확인). 받은 그림은 저장하지 않는다.
 */
@Component
public class LinkMetadata {
    private static final Logger log = LoggerFactory.getLogger(LinkMetadata.class);
    private static final long JSON_MAX = 1024 * 1024;
    private static final long IMAGE_MAX = 5L * 1024 * 1024;

    private final String youtubeKey;
    private final String metaToken;
    private final String metaGraphVersion;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();

    public LinkMetadata(@Value("${sotdam.extract.youtube-key:${YOUTUBE_API_KEY:}}") String youtubeKey,
                        @Value("${sotdam.extract.meta-oembed-token:${META_OEMBED_TOKEN:}}") String metaToken,
                        @Value("${sotdam.extract.meta-graph-version:v23.0}") String metaGraphVersion) {
        this.youtubeKey = youtubeKey == null ? "" : youtubeKey.trim();
        this.metaToken = metaToken == null ? "" : metaToken.trim();
        this.metaGraphVersion = metaGraphVersion;
    }

    /** description: 설명란 또는 캡션(없으면 빈 문자열) · durationSeconds: 모르면 0 */
    public record Meta(String title, String description, String thumbnailUrl, int durationSeconds) {
        public boolean hasDescription() { return description != null && !description.isBlank(); }
    }

    public Meta fetch(VideoLink.Parsed p) {
        return switch (p.platform()) {
            case "YOUTUBE" -> youtube(p);
            case "TIKTOK" -> oembed("https://www.tiktok.com/oembed?url=" + enc(p.canonicalUrl()), true);
            case "INSTAGRAM" -> metaToken.isBlank() ? new Meta("", "", null, 0)
                    : oembed("https://graph.facebook.com/" + metaGraphVersion + "/instagram_oembed?url=" + enc(p.canonicalUrl()) + "&access_token=" + enc(metaToken), true);
            default -> new Meta("", "", null, 0);
        };
    }

    private Meta youtube(VideoLink.Parsed p) {
        String fallbackThumb = "https://i.ytimg.com/vi/" + p.id() + "/hqdefault.jpg";
        if (!youtubeKey.isBlank()) {
            Optional<JsonNode> n = getJson("https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=" + enc(p.id()) + "&key=" + enc(youtubeKey));
            if (n.isPresent() && n.get().path("items").size() > 0) {
                JsonNode item = n.get().path("items").get(0);
                JsonNode sn = item.path("snippet");
                JsonNode th = sn.path("thumbnails");
                String thumb = null;
                for (String k : new String[]{"maxres", "standard", "high", "medium"}) {
                    String u = th.path(k).path("url").asText("");
                    if (!u.isBlank()) { thumb = u; break; }
                }
                return new Meta(sn.path("title").asText(""), sn.path("description").asText(""), thumb == null ? fallbackThumb : thumb,
                        isoSeconds(item.path("contentDetails").path("duration").asText("")));
            }
        }
        Meta o = oembed("https://www.youtube.com/oembed?format=json&url=" + enc(p.canonicalUrl()), false);
        return new Meta(o.title(), "", o.thumbnailUrl() == null ? fallbackThumb : o.thumbnailUrl(), 0);
    }

    /** captionIsTitle: 틱톡 · 인스타그램은 oEmbed 의 title 이 캡션 전체다 */
    private Meta oembed(String url, boolean captionIsTitle) {
        Optional<JsonNode> n = getJson(url);
        if (n.isEmpty()) return new Meta("", "", null, 0);
        String title = n.get().path("title").asText("");
        String thumb = n.get().path("thumbnail_url").asText("");
        return captionIsTitle ? new Meta(firstLine(title), title, thumb.isBlank() ? null : thumb, 0) : new Meta(title, "", thumb.isBlank() ? null : thumb, 0);
    }

    /**
     * 유튜브가 자동으로 만든 영상 중간 장면(hq1 · hq2 · hq3 = 약 25% · 50% · 75% 지점). 없는 장면은 작은 회색 그림이 와서 버린다.
     * 대표 장면과 같은 공개 이미지 서버(i.ytimg.com)에서만 받는다.
     */
    public List<ClaudeClient.Image> youtubeMiddleFrames(String videoId) {
        List<ClaudeClient.Image> out = new ArrayList<>();
        if (videoId == null || !videoId.matches("[A-Za-z0-9_-]{11}")) return out;
        for (int i = 1; i <= 3; i++)
            thumbnail("https://i.ytimg.com/vi/" + videoId + "/hq" + i + ".jpg").filter(img -> img.bytes().length > MIDDLE_FRAME_MIN_BYTES).ifPresent(out::add);
        return out;
    }

    /** 이보다 작은 그림은 '장면 없음' 회색 그림(120x90)이다 */
    static final int MIDDLE_FRAME_MIN_BYTES = 4000;

    /** 대표 이미지(플랫폼 이미지 서버에서만). 못 받으면 empty */
    public Optional<ClaudeClient.Image> thumbnail(String url) {
        if (url == null || !VideoLink.thumbnailHostAllowed(url)) return Optional.empty();
        try {
            URI u = RecipeImporter.guard(url);
            HttpResponse<InputStream> res = http.send(HttpRequest.newBuilder(u).timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofInputStream());
            if (res.statusCode() != 200) { res.body().close(); return Optional.empty(); }
            byte[] b = read(res.body(), IMAGE_MAX);
            if (b == null) return Optional.empty();
            String type = StorageService.sniffType(b);
            if (type == null || !(type.equals("image/jpeg") || type.equals("image/png") || type.equals("image/webp"))) return Optional.empty();
            return Optional.of(new ClaudeClient.Image(type, b));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("대표 이미지 받기 실패: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    private Optional<JsonNode> getJson(String url) {
        try {
            HttpResponse<InputStream> res = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                    .header("Accept", "application/json").GET().build(), HttpResponse.BodyHandlers.ofInputStream());
            if (res.statusCode() != 200) {
                res.body().close();
                log.warn("영상 정보 읽기 실패: status={}", res.statusCode()); // 주소에 키가 들어 있을 수 있어 주소는 남기지 않는다
                return Optional.empty();
            }
            byte[] b = read(res.body(), JSON_MAX);
            return b == null ? Optional.empty() : Optional.of(Json.MAPPER.readTree(new String(b, StandardCharsets.UTF_8)));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("영상 정보 읽기 오류: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    private static byte[] read(InputStream in, long max) throws IOException {
        try (in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            long total = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > max) return null;
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }

    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    static String firstLine(String s) {
        String t = s == null ? "" : s.strip();
        int nl = t.indexOf('\n');
        String line = nl < 0 ? t : t.substring(0, nl);
        return line.length() > 120 ? line.substring(0, 120) : line;
    }

    /** PT1H2M3S → 3723 */
    static int isoSeconds(String iso) {
        Matcher m = Pattern.compile("^P(?:(\\d+)D)?T?(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?$").matcher(iso == null ? "" : iso);
        if (!m.matches()) return 0;
        int d = m.group(1) == null ? 0 : Integer.parseInt(m.group(1)), h = m.group(2) == null ? 0 : Integer.parseInt(m.group(2));
        int mi = m.group(3) == null ? 0 : Integer.parseInt(m.group(3)), s = m.group(4) == null ? 0 : Integer.parseInt(m.group(4));
        return d * 86400 + h * 3600 + mi * 60 + s;
    }
}
