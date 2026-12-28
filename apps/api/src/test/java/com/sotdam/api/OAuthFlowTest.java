package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.sotdam.api.common.Json;
import com.sotdam.api.user.oauth.OAuthProviders;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;

/** SNS 간편 로그인: 시작 → 서비스 다녀옴(가짜) → 일회용 code → verifier 로 토큰. 쿠키 · verifier 가 안 맞으면 막힌다. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class OAuthFlowTest {
    @LocalServerPort int port;
    @MockitoBean OAuthProviders providers;
    final HttpClient http = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build();

    static String s256(String v) throws Exception {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(v.getBytes(StandardCharsets.US_ASCII)));
    }

    HttpResponse<String> get(String path, String cookie) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).GET();
        if (cookie != null) b.header("Cookie", cookie);
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    HttpResponse<String> exchange(String code, String verifier) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/auth/oauth/exchange"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(Json.write(Map.of("code", code, "verifier", verifier)))).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    /** 시작해서 서비스로 보내질 때의 state 와 쿠키. */
    String[] start(String provider, String client, String verifier) throws Exception { return start(provider, client, verifier, true); }

    String[] start(String provider, String client, String verifier, boolean over14) throws Exception {
        when(providers.isEnabled(provider)).thenReturn(true);
        when(providers.authorizeUrl(eq(provider), any())).thenAnswer(a -> "https://provider.example/auth?state=" + a.getArgument(1));
        var r = get("/auth/oauth/" + provider + "/start?client=" + client + "&next=%2Fme&challenge=" + s256(verifier) + (over14 ? "&over14=true" : ""), null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(302);
        String state = r.headers().firstValue("Location").orElseThrow().split("state=")[1];
        String cookie = r.headers().firstValue("Set-Cookie").orElseThrow().split(";")[0];
        return new String[] {state, cookie};
    }

    static Map<String, String> fragment(String location) {
        String frag = location.substring(location.indexOf('#') + 1);
        var m = new java.util.HashMap<String, String>();
        for (String kv : frag.split("&")) { String[] p = kv.split("=", 2); m.put(p[0], URLDecoder.decode(p[1], StandardCharsets.UTF_8)); }
        return m;
    }

    @Test
    void 웹_간편가입_후_다시_로그인하면_같은_계정() throws Exception {
        when(providers.enabled()).thenReturn(List.of("kakao"));
        when(providers.fetchProfile(eq("kakao"), eq("abc"), any())).thenReturn(new OAuthProviders.Profile("k-1001", "sns-new@example.com", true, "카카오 요리사"));
        assertThat(get("/auth/oauth/providers", null).body()).contains("kakao");

        String v = "v".repeat(50);
        String[] s = start("kakao", "web", v);
        var cb = get("/auth/oauth/kakao/callback?code=abc&state=" + s[0], s[1]);
        assertThat(cb.statusCode()).isEqualTo(302);
        String loc = cb.headers().firstValue("Location").orElseThrow();
        assertThat(loc).contains("/login/sns#").doesNotContain("accessToken");
        Map<String, String> f = fragment(loc);
        assertThat(f.get("next")).isEqualTo("/me");

        // verifier 가 틀리면 토큰을 주지 않고, code 는 한 번 쓰면 사라진다
        assertThat(exchange(f.get("code"), "w".repeat(50)).statusCode()).isEqualTo(401);
        String[] s2 = start("kakao", "web", v);
        String code2 = fragment(get("/auth/oauth/kakao/callback?code=abc&state=" + s2[0], s2[1]).headers().firstValue("Location").orElseThrow()).get("code");
        var ok = exchange(code2, v);
        assertThat(ok.statusCode()).isEqualTo(200);
        JsonNode user = Json.MAPPER.readTree(ok.body()).get("user");
        assertThat(user.get("email").asText()).isEqualTo("sns-new@example.com");
        assertThat(user.get("displayName").asText()).isEqualTo("카카오 요리사");
        assertThat(exchange(code2, v).statusCode()).isEqualTo(401);

        // 세 번째 로그인도 같은 사용자
        String[] s3 = start("kakao", "web", v);
        String code3 = fragment(get("/auth/oauth/kakao/callback?code=abc&state=" + s3[0], s3[1]).headers().firstValue("Location").orElseThrow()).get("code");
        assertThat(Json.MAPPER.readTree(exchange(code3, v).body()).get("user").get("id").asLong()).isEqualTo(user.get("id").asLong());
    }

    @Test
    void 시작한_화면_주소로_돌아가고_허용하지_않은_주소는_기본_화면으로() throws Exception {
        when(providers.isEnabled("kakao")).thenReturn(true);
        when(providers.authorizeUrl(eq("kakao"), any())).thenAnswer(a -> "https://provider.example/auth?state=" + a.getArgument(1));
        // 기본 화면은 localhost:3000, 허용 목록에 3001 도 있다
        var cases = Map.of(
                "http://localhost:3001", "http://localhost:3001/login/sns#",
                "https://evil.example", "http://localhost:3000/login/sns#",
                "http://localhost:3001.evil.example", "http://localhost:3000/login/sns#",
                "http://localhost:3001@evil.example", "http://localhost:3000/login/sns#",
                "", "http://localhost:3000/login/sns#");
        for (var c : cases.entrySet()) {
            var r = get("/auth/oauth/kakao/start?client=web&challenge=" + s256("e".repeat(50)) + "&web="
                    + java.net.URLEncoder.encode(c.getKey(), StandardCharsets.UTF_8), null);
            String state = r.headers().firstValue("Location").orElseThrow().split("state=")[1];
            String cookie = r.headers().firstValue("Set-Cookie").orElseThrow().split(";")[0];
            var cb = get("/auth/oauth/kakao/callback?error=access_denied&state=" + state, cookie);
            assertThat(cb.headers().firstValue("Location").orElseThrow()).as(c.getKey()).startsWith(c.getValue());
        }
    }

    @Test
    void 쿠키가_없는_콜백은_막힌다_남이_만든_링크() throws Exception {
        when(providers.fetchProfile(any(), any(), any())).thenReturn(new OAuthProviders.Profile("g-1", null, false, "x"));
        String[] s = start("google", "web", "a".repeat(50));
        var cb = get("/auth/oauth/google/callback?code=abc&state=" + s[0], null);
        assertThat(fragment(cb.headers().firstValue("Location").orElseThrow()).get("error")).isEqualTo("expired");
    }

    @Test
    void 앱은_sotdam_주소로_돌아가고_확인안된_이메일은_기존계정에_잇지_않는다() throws Exception {
        // user@sotdam.dev 는 시연 계정 — 네이버(이메일 확인 여부 모름)로는 그 계정에 들어가지 못한다
        when(providers.fetchProfile(eq("naver"), any(), any())).thenReturn(new OAuthProviders.Profile("n-77", "user@sotdam.dev", false, "네이버"));
        String v = "b".repeat(50);
        String[] s = start("naver", "app", v);
        var cbr = get("/auth/oauth/naver/callback?code=abc&state=" + s[0], s[1]);
        String loc = cbr.headers().firstValue("Location").orElseThrow(() -> new AssertionError(cbr.statusCode() + " " + cbr.body()));
        assertThat(loc).startsWith("sotdam://auth?code=");
        JsonNode user = Json.MAPPER.readTree(exchange(loc.split("code=")[1], v).body()).get("user");
        assertThat(user.get("email").asText()).isNotEqualTo("user@sotdam.dev").endsWith("@sns.sotdam.invalid");
    }

    @Test
    void 만14세_확인_없이는_새_계정을_만들지_않고_이미_있는_계정은_들어간다() throws Exception {
        when(providers.fetchProfile(eq("kakao"), eq("young"), any())).thenReturn(new OAuthProviders.Profile("k-age-1", "sns-age@example.com", true, "새손님"));
        String v = "d".repeat(50);
        // 확인 없이 처음 가입 → 계정을 만들지 않고 age 로 돌려보냄(웹은 다시 시작할 서비스 이름도 함께)
        String[] s = start("kakao", "web", v, false);
        Map<String, String> f = fragment(get("/auth/oauth/kakao/callback?code=young&state=" + s[0], s[1]).headers().firstValue("Location").orElseThrow());
        assertThat(f.get("error")).isEqualTo("age");
        assertThat(f.get("provider")).isEqualTo("kakao");
        assertThat(f).doesNotContainKey("code");
        // 앱도 age
        String[] sa = start("kakao", "app", v, false);
        assertThat(get("/auth/oauth/kakao/callback?code=young&state=" + sa[0], sa[1]).headers().firstValue("Location").orElseThrow()).isEqualTo("sotdam://auth?error=age");
        // 확인하고 가입 → 계정 생김
        String[] s2 = start("kakao", "web", v, true);
        String code = fragment(get("/auth/oauth/kakao/callback?code=young&state=" + s2[0], s2[1]).headers().firstValue("Location").orElseThrow()).get("code");
        long id = Json.MAPPER.readTree(exchange(code, v).body()).get("user").get("id").asLong();
        // 이미 이은 계정은 다음 로그인에서 확인을 다시 묻지 않는다
        String[] s3 = start("kakao", "web", v, false);
        String code3 = fragment(get("/auth/oauth/kakao/callback?code=young&state=" + s3[0], s3[1]).headers().firstValue("Location").orElseThrow()).get("code");
        assertThat(Json.MAPPER.readTree(exchange(code3, v).body()).get("user").get("id").asLong()).isEqualTo(id);
    }

    @Test
    void 서비스에서_취소하면_취소로_돌아간다() throws Exception {
        String[] s = start("line", "web", "c".repeat(50));
        var cb = get("/auth/oauth/line/callback?error=access_denied&state=" + s[0], s[1]);
        assertThat(fragment(cb.headers().firstValue("Location").orElseThrow()).get("error")).isEqualTo("cancelled");
    }
}
