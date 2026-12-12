package com.sotdam.api.user.oauth;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * SNS 간편 로그인 서비스 4곳(카카오 · 네이버 · 구글 · LINE)의 주소와 키, 그리고 '코드 → 사용자 정보' 교환.
 * 키(client id · secret)는 서버 환경 변수로만 받는다. id 가 비어 있는 서비스는 꺼진 것으로 보고 버튼도 내보내지 않는다.
 * 돌아올 주소(redirect_uri)는 {callback-base}/api/v1/auth/oauth/{서비스}/callback — 각 서비스 개발자 화면에 이 주소를 그대로 등록한다.
 */
@Component
public class OAuthProviders {
    private static final Logger log = LoggerFactory.getLogger(OAuthProviders.class);

    /** 서비스가 확인해 준 사용자. emailVerified: 이 서비스가 이메일 주인임을 확인했다고 밝힌 경우만 true. */
    public record Profile(String id, String email, boolean emailVerified, String name) {}

    record Provider(String key, String clientId, String clientSecret, String authUrl, String scope) {
        boolean enabled() { return clientId != null && !clientId.isBlank(); }
    }

    private final Map<String, Provider> providers = new LinkedHashMap<>();
    private final String callbackBase;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public OAuthProviders(@Value("${sotdam.oauth.callback-base}") String callbackBase,
                          @Value("${sotdam.oauth.kakao.client-id:}") String kakaoId, @Value("${sotdam.oauth.kakao.client-secret:}") String kakaoSecret,
                          @Value("${sotdam.oauth.naver.client-id:}") String naverId, @Value("${sotdam.oauth.naver.client-secret:}") String naverSecret,
                          @Value("${sotdam.oauth.google.client-id:}") String googleId, @Value("${sotdam.oauth.google.client-secret:}") String googleSecret,
                          @Value("${sotdam.oauth.line.client-id:}") String lineId, @Value("${sotdam.oauth.line.client-secret:}") String lineSecret) {
        this.callbackBase = callbackBase.replaceAll("/+$", "");
        providers.put("kakao", new Provider("kakao", kakaoId, kakaoSecret, "https://kauth.kakao.com/oauth/authorize", null));
        providers.put("naver", new Provider("naver", naverId, naverSecret, "https://nid.naver.com/oauth2.0/authorize", null));
        providers.put("google", new Provider("google", googleId, googleSecret, "https://accounts.google.com/o/oauth2/v2/auth", "openid email profile"));
        providers.put("line", new Provider("line", lineId, lineSecret, "https://access.line.me/oauth2/v2.1/authorize", "profile openid email"));
    }

    /** 켜진 서비스(키가 있는 곳)만, 화면에 보일 순서대로. */
    public List<String> enabled() {
        return providers.values().stream().filter(Provider::enabled).map(Provider::key).toList();
    }

    public boolean isEnabled(String key) {
        Provider p = providers.get(key);
        return p != null && p.enabled();
    }

    public String redirectUri(String key) { return callbackBase + "/api/v1/auth/oauth/" + key + "/callback"; }

    /** 사용자를 보낼 서비스 로그인 화면 주소. */
    public String authorizeUrl(String key, String state) {
        Provider p = providers.get(key);
        Map<String, String> q = new LinkedHashMap<>();
        q.put("response_type", "code");
        q.put("client_id", p.clientId());
        q.put("redirect_uri", redirectUri(key));
        q.put("state", state);
        if (p.scope() != null) q.put("scope", p.scope());
        if ("google".equals(key)) q.put("prompt", "select_account");
        return p.authUrl() + "?" + form(q);
    }

    /** 서비스가 돌려준 code 로 사용자 정보를 받는다. 실패하면 IllegalStateException. */
    public Profile fetchProfile(String key, String code, String state) {
        Provider p = providers.get(key);
        return switch (key) {
            case "kakao" -> kakao(p, code);
            case "naver" -> naver(p, code, state);
            case "google" -> google(p, code);
            case "line" -> line(p, code);
            default -> throw new IllegalStateException("unknown provider");
        };
    }

    private Profile kakao(Provider p, String code) {
        Map<String, String> f = tokenForm(p, "kakao", code);
        JsonNode tok = postForm("https://kauth.kakao.com/oauth/token", f);
        JsonNode me = getJson("https://kapi.kakao.com/v2/user/me", text(tok, "access_token"));
        JsonNode acc = me.path("kakao_account");
        String email = text(acc, "email");
        boolean verified = acc.path("is_email_verified").asBoolean(false) && acc.path("is_email_valid").asBoolean(false);
        String name = text(acc.path("profile"), "nickname");
        if (name == null) name = text(me.path("properties"), "nickname");
        return new Profile(me.path("id").asString(""), email, verified, name);
    }

    private Profile naver(Provider p, String code, String state) {
        Map<String, String> f = tokenForm(p, "naver", code);
        f.put("state", state);
        JsonNode tok = postForm("https://nid.naver.com/oauth2.0/token", f);
        JsonNode me = getJson("https://openapi.naver.com/v1/nid/me", text(tok, "access_token")).path("response");
        String name = text(me, "nickname");
        if (name == null) name = text(me, "name");
        // 네이버는 이메일 확인 여부를 따로 알려 주지 않는다 → 기존 계정에 자동으로 잇지 않는다
        return new Profile(text(me, "id"), text(me, "email"), false, name);
    }

    private Profile google(Provider p, String code) {
        JsonNode tok = postForm("https://oauth2.googleapis.com/token", tokenForm(p, "google", code));
        JsonNode me = getJson("https://openidconnect.googleapis.com/v1/userinfo", text(tok, "access_token"));
        return new Profile(text(me, "sub"), text(me, "email"), me.path("email_verified").asBoolean(false), text(me, "name"));
    }

    private Profile line(Provider p, String code) {
        JsonNode tok = postForm("https://api.line.me/oauth2/v2.1/token", tokenForm(p, "line", code));
        // id_token 을 LINE 이 직접 검증해 준 내용으로 읽는다(서명 · 만료 · 받는 쪽 확인)
        Map<String, String> v = new LinkedHashMap<>();
        v.put("id_token", text(tok, "id_token"));
        v.put("client_id", p.clientId());
        JsonNode me = postForm("https://api.line.me/oauth2/v2.1/verify", v);
        // LINE 이메일은 따로 신청해야 받고, 확인 여부를 알려 주지 않는다 → 기존 계정에 자동으로 잇지 않는다
        return new Profile(text(me, "sub"), text(me, "email"), false, text(me, "name"));
    }

    private Map<String, String> tokenForm(Provider p, String key, String code) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("grant_type", "authorization_code");
        f.put("client_id", p.clientId());
        if (p.clientSecret() != null && !p.clientSecret().isBlank()) f.put("client_secret", p.clientSecret());
        f.put("redirect_uri", redirectUri(key));
        f.put("code", code);
        return f;
    }

    private JsonNode postForm(String url, Map<String, String> body) {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/x-www-form-urlencoded;charset=utf-8")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(form(body))).build();
        return send(req);
    }

    private JsonNode getJson(String url, String accessToken) {
        if (accessToken == null) throw new IllegalStateException("no access token");
        HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + accessToken).header("Accept", "application/json").GET().build();
        return send(req);
    }

    private JsonNode send(HttpRequest req) {
        try {
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 != 2) {
                // 응답 본문에는 토큰이 없지만, 길이만 줄여 남긴다
                String body = res.body() == null ? "" : res.body();
                log.warn("oauth {} {} → {} {}", req.method(), req.uri().getHost(), res.statusCode(), body.substring(0, Math.min(200, body.length())));
                throw new IllegalStateException("oauth http " + res.statusCode());
            }
            return Json.MAPPER.readTree(res.body());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("interrupted", e);
        } catch (java.io.IOException e) {
            throw new IllegalStateException("oauth io: " + e.getMessage(), e);
        }
    }

    private static String text(JsonNode n, String field) {
        JsonNode v = n == null ? null : n.get(field);
        if (v == null || v.isNull()) return null;
        String s = v.asString("");
        return s.isBlank() ? null : s;
    }

    private static String form(Map<String, String> m) {
        List<String> parts = new ArrayList<>();
        m.forEach((k, v) -> parts.add(enc(k) + "=" + enc(v == null ? "" : v)));
        return parts.stream().collect(Collectors.joining("&"));
    }

    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }
}
