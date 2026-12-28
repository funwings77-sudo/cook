package com.sotdam.api.user.oauth;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.security.JwtService;
import com.sotdam.api.user.AuthController.AuthResponse;
import com.sotdam.api.user.Role;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import com.sotdam.api.user.UserViews;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;

/**
 * SNS 간편가입 · 로그인.
 * <pre>
 *  1) 화면/앱 → GET  /auth/oauth/{p}/start?client=web|app&challenge=…&next=…   → 302 서비스 로그인 화면 (state · 브라우저 쿠키)
 *  2) 서비스   → GET  /auth/oauth/{p}/callback?code&state                     → 서버가 code 로 사용자 확인 · 가입/로그인
 *                                                                             → 302 화면 /login/sns#code=… 또는 sotdam://auth?code=…
 *  3) 화면/앱 → POST /auth/oauth/exchange {code, verifier}                     → 로그인 토큰
 * </pre>
 * 로그인 토큰은 주소에 싣지 않는다: 2)는 2분짜리 일회용 code 만 넘기고, 3)에서 1)을 시작한 쪽만 아는 verifier(PKCE 방식)로 바꾼다.
 * 화면 주소가 여럿이면(서버 도메인 · Vercel) 1)의 web=… 으로 시작한 화면에 돌려보낸다 — verifier 가 그 주소의 탭에만 있기 때문.
 * 아무 데나 보내지 않게 sotdam.cors.origins 에 있는 주소와 똑같을 때만 받고, 아니면 기본 화면 주소로 보낸다.
 * state 는 1)에서 준 브라우저 쿠키와 맞아야 한다 — 남이 만든 로그인 링크로 남의 계정에 로그인되는 일을 막는다.
 */
@RestController
@RequestMapping("/api/v1/auth/oauth")
public class OAuthController {
    private static final Logger log = LoggerFactory.getLogger(OAuthController.class);
    private static final String COOKIE = "sotdam_oauth";
    private static final Duration STATE_TTL = Duration.ofMinutes(10);
    private static final Duration HANDOFF_TTL = Duration.ofMinutes(2);
    private static final int MAX_PENDING = 20_000;
    static final String APP_RETURN = "sotdam://auth";

    record Pending(String provider, String client, String next, String web, String challenge, String browserNonce, boolean over14, Instant expires) {}
    record Handoff(long userId, String challenge, Instant expires) {}
    public record ExchangeBody(@NotBlank String code, @NotBlank String verifier) {}

    private final Map<String, Pending> pending = new ConcurrentHashMap<>();
    private final Map<String, Handoff> handoffs = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    private final OAuthProviders providers;
    private final SocialAccountRepository socials;
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final JwtEncoder jwtEncoder;
    private final UserViews views;
    private final TransactionTemplate tx;
    private final String webBase;
    private final Set<String> webOrigins;

    public OAuthController(OAuthProviders providers, SocialAccountRepository socials, UserRepository users, PasswordEncoder encoder,
                           JwtService jwt, JwtEncoder jwtEncoder, UserViews views, TransactionTemplate tx,
                           @Value("${sotdam.web-base-url}") String webBase,
                           @Value("${sotdam.cors.origins}") List<String> origins) {
        this.providers = providers;
        this.socials = socials;
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
        this.jwtEncoder = jwtEncoder;
        this.views = views;
        this.tx = tx;
        this.webBase = webBase.replaceAll("/+$", "");
        this.webOrigins = origins.stream().map(o -> o.strip().replaceAll("/+$", ""))
                .filter(o -> o.matches("https?://[A-Za-z0-9.:-]+")).collect(Collectors.toUnmodifiableSet());
    }

    /** 켜진 서비스 목록 — 화면은 이 목록에 있는 버튼만 보인다. */
    @GetMapping("/providers")
    public List<String> list() { return providers.enabled(); }

    @GetMapping("/{provider}/start")
    public ResponseEntity<Void> start(@PathVariable String provider, @RequestParam(defaultValue = "web") String client,
                                      @RequestParam String challenge, @RequestParam(required = false) String next,
                                      @RequestParam(required = false) String web,
                                      @RequestParam(defaultValue = "false") boolean over14,
                                      HttpServletRequest req) {
        if (!providers.isEnabled(provider)) throw ApiException.notFound("로그인 방법");
        if (!client.equals("web") && !client.equals("app")) throw ApiException.invalid("client 는 web 또는 app 이에요");
        if (!challenge.matches("[A-Za-z0-9_-]{43}")) throw ApiException.invalid("challenge 형식이 맞지 않아요");
        sweep();
        if (pending.size() > MAX_PENDING) throw ApiException.limit("잠시 뒤 다시 시도해 주세요");
        String state = token();
        String nonce = token();
        pending.put(state, new Pending(provider, client, safeNext(next), web != null && webOrigins.contains(web) ? web : webBase, challenge, nonce, over14, Instant.now().plus(STATE_TTL)));
        ResponseCookie cookie = ResponseCookie.from(COOKIE, nonce).httpOnly(true).secure(isHttps(req)).sameSite("Lax")
                .path("/api/v1/auth/oauth").maxAge(STATE_TTL).build();
        return ResponseEntity.status(HttpStatus.FOUND).header(HttpHeaders.SET_COOKIE, cookie.toString())
                .location(URI.create(providers.authorizeUrl(provider, state))).build();
    }

    @GetMapping("/{provider}/callback")
    public ResponseEntity<Void> callback(@PathVariable String provider, @RequestParam(required = false) String code,
                                         @RequestParam(required = false) String state, @RequestParam(required = false) String error,
                                         @CookieValue(name = COOKIE, required = false) String browserNonce,
                                         HttpServletRequest req, HttpServletResponse res) {
        Pending p = state == null ? null : pending.remove(state);
        clearCookie(res, isHttps(req));
        if (p == null || p.expires().isBefore(Instant.now()) || !p.provider().equals(provider)) {
            return redirectWeb("expired", null);
        }
        if (browserNonce == null || !MessageDigest.isEqual(browserNonce.getBytes(StandardCharsets.UTF_8), p.browserNonce().getBytes(StandardCharsets.UTF_8))) {
            return back(p, "expired", null);
        }
        if (error != null || code == null) return back(p, "cancelled", null);
        OAuthProviders.Profile profile;
        try {
            profile = providers.fetchProfile(provider, code, state);
        } catch (RuntimeException e) {
            log.warn("oauth {} profile failed: {}", provider, e.getMessage());
            return back(p, "failed", null);
        }
        if (profile.id() == null || profile.id().isBlank()) return back(p, "failed", null);
        User u = tx.execute(s -> findOrCreate(provider, profile, p.over14()));
        // 처음 가입하는 SNS 계정인데 만 14세 이상 확인이 없으면 계정을 만들지 않고 돌려보낸다(화면이 확인 뒤 다시 시작)
        if (u == null) return back(p, "age", null);
        if (u.isSuspended()) return back(p, "suspended", null);
        sweep();
        String handoff = token();
        handoffs.put(handoff, new Handoff(u.getId(), p.challenge(), Instant.now().plus(HANDOFF_TTL)));
        return back(p, null, handoff);
    }

    @PostMapping("/exchange")
    public AuthResponse exchange(@Valid @RequestBody ExchangeBody b) {
        Handoff h = handoffs.remove(b.code());
        if (h == null || h.expires().isBefore(Instant.now()) || !h.challenge().equals(s256(b.verifier()))) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인 시간이 지났어요. 다시 시도해 주세요");
        }
        User u = users.findById(h.userId()).orElseThrow(ApiException::unauthorized);
        if (u.isSuspended()) throw ApiException.forbidden("이용이 정지된 계정이에요. 고객센터에 문의해 주세요");
        return new AuthResponse(jwt.issue(jwtEncoder, u), views.of(u));
    }

    /**
     * 이미 이은 SNS 계정이면 그 사용자. 아니면
     *  · 서비스가 '확인된 이메일'이라고 밝혔고 같은 이메일 계정이 있으면 그 계정에 잇는다(카카오 · 구글).
     *  · 그 밖에는 새로 가입시킨다. 이메일이 없거나 이미 쓰이고 있으면 로그인에 쓰지 않는 자리 이메일을 넣는다.
     *    새로 가입하는데 만 14세 이상 확인(over14)이 없으면 아무것도 만들지 않고 null.
     */
    User findOrCreate(String provider, OAuthProviders.Profile prof, boolean over14) {
        var linked = socials.findByProviderAndProviderUserId(provider, prof.id());
        if (linked.isPresent()) return users.findById(linked.get().getUserId()).orElseThrow();
        String email = prof.email() == null ? null : prof.email().trim().toLowerCase();
        User u = null;
        if (email != null && prof.emailVerified()) u = users.findByEmailIgnoreCase(email).orElse(null);
        if (u == null) {
            if (!over14) return null;
            u = new User();
            boolean emailFree = email != null && users.findByEmailIgnoreCase(email).isEmpty();
            u.setEmail(emailFree ? email : provider + "." + prof.id() + "@sns.sotdam.invalid");
            // SNS 로만 들어오는 계정: 아무도 모르는 비밀번호(이메일 로그인 불가)
            u.setPasswordHash(encoder.encode(token()));
            u.setDisplayName(displayName(prof.name()));
            u.setRoleList(List.of(Role.USER.name()));
            u.setAgeConfirmedAt(Instant.now());
            users.save(u);
        }
        SocialAccount s = new SocialAccount();
        s.setUserId(u.getId());
        s.setProvider(provider);
        s.setProviderUserId(prof.id());
        s.setEmail(email);
        socials.save(s);
        return u;
    }

    private static String displayName(String name) {
        String n = name == null ? "" : name.strip();
        if (n.isEmpty()) n = "솥담 요리사";
        return n.length() > 40 ? n.substring(0, 40) : n;
    }

    private ResponseEntity<Void> back(Pending p, String error, String handoff) {
        if ("app".equals(p.client())) {
            String q = error != null ? "error=" + error : "code=" + handoff;
            return found(APP_RETURN + "?" + q);
        }
        return redirectWeb(p.web(), error, error == null ? handoff : null, p.next(), p.provider());
    }

    private ResponseEntity<Void> redirectWeb(String error, String handoff) { return redirectWeb(webBase, error, handoff, "/", null); }

    private ResponseEntity<Void> redirectWeb(String base, String error, String handoff, String next, String provider) {
        // 주소 뒤 # 조각은 서버로 가지 않아 로그 · 리퍼러에 남지 않는다
        String frag = (error != null ? "error=" + error : "code=" + handoff) + "&next=" + URLEncoder.encode(next, StandardCharsets.UTF_8);
        if ("age".equals(error) && provider != null) frag += "&provider=" + provider;
        return found(base + "/login/sns#" + frag);
    }

    private static ResponseEntity<Void> found(String url) {
        return ResponseEntity.status(HttpStatus.FOUND).header(HttpHeaders.CACHE_CONTROL, "no-store").location(URI.create(url)).build();
    }

    private static void clearCookie(HttpServletResponse res, boolean secure) {
        res.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(COOKIE, "").httpOnly(true).secure(secure).sameSite("Lax")
                .path("/api/v1/auth/oauth").maxAge(0).build().toString());
    }

    private static boolean isHttps(HttpServletRequest req) {
        return req.isSecure() || "https".equalsIgnoreCase(req.getHeader("X-Forwarded-Proto"));
    }

    static String safeNext(String n) {
        return n != null && n.startsWith("/") && !n.startsWith("//") && !n.contains("\\") && n.length() <= 300 ? n : "/";
    }

    static String s256(String verifier) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(d);
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private String token() {
        byte[] b = new byte[32];
        random.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    private void sweep() {
        Instant now = Instant.now();
        pending.values().removeIf(x -> x.expires().isBefore(now));
        handoffs.values().removeIf(x -> x.expires().isBefore(now));
    }
}
