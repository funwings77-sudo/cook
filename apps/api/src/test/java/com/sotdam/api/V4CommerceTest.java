package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.common.Months;
import com.sotdam.api.live.LiveService;
import com.sotdam.api.market.BrandInsightService;
import com.sotdam.api.sponsor.SponsorController;
import com.sotdam.api.tester.TesterService;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/** v4 S1: 라이브 · 판촉 쿠폰 · 협찬 · 체험단·입점 심사·리뷰 · 매거진 · 도구·지역 · 바코드 · 문맥 타기팅 · 브랜드 분석 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v4commerce;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.billing.instant-web-checkout=false",
        "sotdam.storage.dir=target-s1/test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class V4CommerceTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired LiveService liveService;
    @Autowired SponsorController sponsorController;
    @Autowired TesterService testerService;
    final HttpClient http = HttpClient.newHttpClient();
    static final Map<String, Object> state = new HashMap<>();

    record Res(int status, JsonNode body) {}

    Res call(String method, String path, String token, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path)).header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode n = null;
        if (!r.body().isBlank() && r.headers().firstValue("Content-Type").orElse("").contains("json")) n = Json.MAPPER.readTree(r.body());
        return new Res(r.statusCode(), n);
    }

    JsonNode ok(Res r) {
        assertThat(r.status()).as(String.valueOf(r.body())).isEqualTo(200);
        return r.body();
    }

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText();
    }

    static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    long uid(String email) { return jdbc.queryForObject("select id from users where email = ?", Long.class, email); }

    long notes(String email, String type) {
        return jdbc.queryForObject("select count(*) from notifications where user_id = ? and type = ?", Long.class, uid(email), type);
    }

    long imbalance() throws Exception { return ok(call("GET", "/master/ledger/check", login("master@sotdam.dev"), null)).get("imbalance").asLong(); }

    long account(String account) {
        return jdbc.queryForObject("select coalesce(sum(credit - debit), 0) from ledger_entries where account = ?", Long.class, account);
    }

    JsonNode pay(String token, Map<String, Object> req, long expectAmount) throws Exception {
        Res pi = call("POST", "/payments/checkout", token, req);
        assertThat(pi.status()).as(String.valueOf(pi.body())).isEqualTo(200);
        assertThat(pi.body().get("amountKrw").asLong()).isEqualTo(expectAmount);
        Res done = call("POST", "/payments/confirm", token, Map.of("orderNo", pi.body().get("orderNo").asText(), "paymentKey", "dev_" + UUID.randomUUID(),
                "amount", expectAmount));
        assertThat(done.status()).as(String.valueOf(done.body())).isEqualTo(200);
        assertThat(done.body().get("status").asText()).isEqualTo("DONE");
        return done.body();
    }

    long productId(String token, String title) throws Exception {
        for (JsonNode p : ok(call("GET", "/studio/products", token, null))) if (p.get("title").asText().equals(title)) return p.get("id").asLong();
        throw new AssertionError(title);
    }

    long recipeId(String slug) { return jdbc.queryForObject("select id from recipes where slug = ?", Long.class, slug); }

    static String in(Duration d) { return Instant.now().plus(d).toString(); }

    Map<String, Object> live(String title, long price, boolean master, Duration startsIn) {
        Map<String, Object> m = new HashMap<>();
        m.put("title", title); m.put("summary", "테스트 라이브예요"); m.put("startsAt", in(startsIn)); m.put("minutes", 60);
        m.put("priceKrw", price); m.put("includedInMaster", master); m.put("level", "EASY"); m.put("streamUrl", "https://stream.sotdam.example/live/" + title.hashCode());
        return m;
    }

    // ───────── 1. 시드·공개 조회 ─────────

    @Test @Order(1)
    void 시드_공개조회_매거진잠금_지역_도구_바코드() throws Exception {
        JsonNode lives = ok(call("GET", "/lives", null, null));
        assertThat(lives.get("total").asInt()).isGreaterThanOrEqualTo(2);
        assertThat(lives.toString()).doesNotContain("streamUrl").doesNotContain("live.sotdam.example"); // 방송 주소는 목록에 없음
        assertThat(ok(call("GET", "/promotions", null, null)).size()).isGreaterThanOrEqualTo(1);       // 파라미터 없이 전체
        assertThat(ok(call("GET", "/tester-campaigns", null, null)).get("total").asInt()).isEqualTo(1);
        assertThat(ok(call("GET", "/studio/brief-market", login("creator@sotdam.dev"), null)).get("total").asInt()).isEqualTo(1);

        // 매거진: FREE는 첫 섹션만(locked), 구독(PLUS)은 전체
        JsonNode cards = ok(call("GET", "/magazine", null, null));
        String slug = cards.get(0).get("slug").asText();
        JsonNode free = ok(call("GET", "/magazine/" + slug, login("free@sotdam.dev"), null));
        assertThat(free.get("locked").asBoolean()).isTrue();
        assertThat(free.get("sections").size()).isEqualTo(1);
        assertThat(free.get("sections").get(0).get("recipes").size()).isPositive();
        JsonNode plus = ok(call("GET", "/magazine/" + slug, login("user@sotdam.dev"), null));
        assertThat(plus.get("locked").asBoolean()).isFalse();
        assertThat(plus.get("sections").size()).isEqualTo(3);
        assertThat(ok(call("GET", "/magazine/" + slug, null, null)).get("locked").asBoolean()).isTrue();

        // 지역 목록·필터, 카드의 region
        JsonNode regions = ok(call("GET", "/recipes/regions?country=KR", null, null));
        assertThat(regions.toString()).contains("경상도").doesNotContain("라치오");
        JsonNode byRegion = ok(call("GET", "/recipes?region=" + enc("경상도"), null, null));
        assertThat(byRegion.get("items").size()).isEqualTo(1);
        assertThat(byRegion.get("items").get(0).get("slug").asText()).isEqualTo("doenjang-stew");
        assertThat(byRegion.get("items").get(0).get("region").asText()).isEqualTo("경상도");
        String creator = login("creator@sotdam.dev");
        long kfr = recipeId("kimchi-fried-rice");
        assertThat(call("PUT", "/studio/recipes/" + kfr + "/region", creator, Map.of("region", "전라도")).status()).isEqualTo(204);
        assertThat(ok(call("GET", "/recipes/kimchi-fried-rice", null, null)).get("region").asText()).isEqualTo("전라도");
        // 지역 여러 개(쉼표): 둘 중 하나라도 맞으면
        JsonNode multi = ok(call("GET", "/recipes?region=" + enc("경상도,전라도"), null, null));
        assertThat(multi.get("items").size()).isEqualTo(2);
        assertThat(multi.toString()).contains("doenjang-stew", "kimchi-fried-rice");
        assertThat(call("PUT", "/studio/recipes/" + kfr + "/region", login("baker@sotdam.dev"), Map.of("region", "x")).status()).isEqualTo(404);

        // 도구 + 마켓 주방용품 연결
        JsonNode tools = ok(call("GET", "/recipes/" + recipeId("country-sourdough") + "/tools", null, null));
        assertThat(tools.get("tools").toString()).contains("무쇠 냄비", "스크래퍼");
        List<String> titles = new ArrayList<>();
        tools.get("products").forEach(p -> titles.add(p.get("title").asText()));
        assertThat(titles).contains("무쇠 냄비 24cm", "스테인리스 반죽 스크래퍼");

        // 바코드 → 상품 · 냉장고 추가
        JsonNode bc = ok(call("GET", "/products/barcode/8809990000014", null, null));
        assertThat(bc.get("product").get("title").asText()).isEqualTo("전통 누룩 500g");
        assertThat(bc.get("ingredientSlug").asText()).isEqualTo("nuruk");
        assertThat(ok(call("GET", "/products/barcode/0000000000000", null, null)).has("product")).isFalse(); // 없음 → null
        assertThat(call("GET", "/products/barcode/12ab", null, null).status()).isEqualTo(422);
        String user = login("user@sotdam.dev");
        JsonNode pantry = ok(call("POST", "/me/pantry/barcode", user, Map.of("code", "8809990000014")));
        assertThat(pantry.toString()).contains("누룩");
        assertThat(call("POST", "/me/pantry/barcode", user, Map.of("code", "8809990000045")).status()).isEqualTo(422); // 재료 정보 없는 냄비
        long pid = bc.get("product").get("id").asLong();
        assertThat(ok(call("GET", "/products/" + pid, null, null)).get("barcode").asText()).isEqualTo("8809990000014");

        // 바코드·도구 등록(중복 바코드 409)
        String biz = login("business@sotdam.dev");
        long pot = productId(biz, "무쇠 냄비 24cm");
        assertThat(call("PUT", "/studio/products/" + pot + "/extras", biz, Map.of("barcode", "8809990000014")).status()).isEqualTo(409);
        assertThat(ok(call("PUT", "/studio/products/" + pot + "/extras", biz, Map.of("tools", List.of("무쇠 냄비", "더치 오븐")))).get("tools").toString())
                .contains("더치 오븐");
    }

    // ───────── 2. 라이브 ─────────

    @Test @Order(2)
    void 라이브_권한_입장시각_결제_마스터패스_알림() throws Exception {
        String creator = login("creator@sotdam.dev"), free = login("free@sotdam.dev"), user = login("user@sotdam.dev");
        // 방송 주소 검사: http·내부망은 422
        Map<String, Object> bad = live("주소 검사", 0, false, Duration.ofHours(1));
        bad.put("streamUrl", "http://stream.sotdam.example/x");
        assertThat(call("POST", "/studio/lives", creator, bad).status()).isEqualTo(422);
        bad.put("streamUrl", "https://127.0.0.1/x");
        assertThat(call("POST", "/studio/lives", creator, bad).status()).isEqualTo(422);
        bad.put("streamUrl", "https://localhost/x");
        assertThat(call("POST", "/studio/lives", creator, bad).status()).isEqualTo(422);
        Map<String, Object> badPrice = live("가격 검사", 7_000, false, Duration.ofHours(1));
        assertThat(call("POST", "/studio/lives", creator, badPrice).status()).isEqualTo(422);

        // 무료 라이브: 5분 뒤 시작 → 10분 전부터 링크
        long soon = ok(call("POST", "/studio/lives", creator, live("곧 시작하는 무료 라이브", 0, false, Duration.ofMinutes(5)))).get("id").asLong();
        JsonNode join = ok(call("GET", "/lives/" + soon + "/join", free, null));
        assertThat(join.get("url").asText()).startsWith("https://stream.sotdam.example/");
        // 2시간 뒤 시작 → 409 NOT_READY
        long later = ok(call("POST", "/studio/lives", creator, live("나중 무료 라이브", 0, false, Duration.ofHours(2)))).get("id").asLong();
        Res early = call("GET", "/lives/" + later + "/join", free, null);
        assertThat(early.status()).isEqualTo(409);
        assertThat(early.body().get("code").asText()).isEqualTo("NOT_READY");
        assertThat(ok(call("GET", "/lives/" + later + "/join", creator, null)).get("url").asText()).isNotBlank(); // 크리에이터는 언제든

        // 시작 30분 전 알림
        ok(call("POST", "/lives/" + soon + "/rsvp", user, null));
        long before = notes("user@sotdam.dev", "LIVE_STARTING");
        assertThat(liveService.notifyStarting(Instant.now())).isPositive();
        assertThat(notes("user@sotdam.dev", "LIVE_STARTING")).isEqualTo(before + 1);
        assertThat(liveService.notifyStarting(Instant.now())).isZero(); // 한 번만

        // 유료 라이브: 잠김 403 → LIVE 결제 → PURCHASED → 입장, 크리에이터 80%
        long paid = ok(call("POST", "/studio/lives", creator, live("유료 라이브", 9_900, false, Duration.ofMinutes(5)))).get("id").asLong();
        assertThat(ok(call("GET", "/lives/" + paid, free, null)).get("access").asText()).isEqualTo("LOCKED");
        Res locked = call("GET", "/lives/" + paid + "/join", free, null);
        assertThat(locked.status()).isEqualTo(403);
        assertThat(locked.body().get("code").asText()).isEqualTo("PLAN_REQUIRED");
        assertThat(call("POST", "/lives/" + paid + "/rsvp", free, null).status()).isEqualTo(403);
        JsonNode done = pay(free, Map.of("kind", "LIVE", "liveId", paid), 9_900);
        state.put("liveOrderNo", done.get("orderNo").asText());
        JsonNode after = ok(call("GET", "/lives/" + paid, free, null));
        assertThat(after.get("access").asText()).isEqualTo("PURCHASED");
        assertThat(after.get("rsvpByMe").asBoolean()).isTrue();
        assertThat(ok(call("GET", "/lives/" + paid + "/join", free, null)).get("url").asText()).isNotBlank();
        assertThat(call("POST", "/payments/checkout", free, Map.of("kind", "LIVE", "liveId", paid)).status()).isEqualTo(409); // 이미 볼 수 있음
        long net = 9_900 - (9_900 - Math.round(9_900 / 1.1)) - jdbc.queryForObject(
                "select channel_fee from purchases where kind = 'LIVE' and target_id = ?", Long.class, paid);
        long share = Math.round(net * 0.8);
        assertThat(jdbc.queryForObject("select amount from earning_lines where stream = 'LIVE_SALE' and payee_id = ?", Long.class, uid("creator@sotdam.dev")))
                .isEqualTo(share);
        assertThat(account("REVENUE:LIVE_FEE")).isEqualTo(Math.round(9_900 / 1.1) - share);
        assertThat(ok(call("GET", "/studio/lives/" + paid + "/attendees", creator, null)).get(0).get("paid").asBoolean()).isTrue();
        assertThat(imbalance()).isZero();

        // 마스터 패스 포함 라이브: MASTER 회원은 무료, 첫 입장이 클래스 풀 근거
        jdbc.update("update subscriptions set plan = 'MASTER' where user_id = ?", uid("user@sotdam.dev"));
        long masterLive = ok(call("POST", "/studio/lives", creator, live("마스터 포함 라이브", 19_900, true, Duration.ofMinutes(5)))).get("id").asLong();
        assertThat(ok(call("GET", "/lives/" + masterLive, user, null)).get("access").asText()).isEqualTo("MASTER");
        long watches = jdbc.queryForObject("select count(*) from class_watches where user_id = ?", Long.class, uid("user@sotdam.dev"));
        ok(call("GET", "/lives/" + masterLive + "/join", user, null));
        ok(call("GET", "/lives/" + masterLive + "/join", user, null));
        assertThat(jdbc.queryForObject("select count(*) from class_watches where user_id = ?", Long.class, uid("user@sotdam.dev"))).isEqualTo(watches + 1);
        jdbc.update("update subscriptions set plan = 'PLUS' where user_id = ?", uid("user@sotdam.dev"));

        // 취소 → 참석자 알림 + 결제 환불(REFUND), 원장 균형
        ok(call("POST", "/studio/lives/" + paid + "/cancel", creator, null));
        assertThat(notes("free@sotdam.dev", "LIVE_CANCELED")).isEqualTo(1);
        assertThat(jdbc.queryForObject("select refunded from purchases where kind = 'LIVE' and target_id = ?", Boolean.class, paid)).isTrue();
        assertThat(jdbc.queryForObject("select coalesce(sum(amount), 0) from earning_lines where stream = 'LIVE_SALE'", Long.class)).isZero();
        assertThat(imbalance()).isZero();
        assertThat(ok(call("GET", "/me/lives", user, null)).toString()).contains("곧 시작하는 무료 라이브");
    }

    // ───────── 3. 판촉 쿠폰 ─────────

    @Test @Order(3)
    void 쿠폰_승인_1인1장_소진_주문할인_성과수수료() throws Exception {
        String biz = login("business@sotdam.dev"), user = login("user@sotdam.dev"), free = login("free@sotdam.dev"), master = login("master@sotdam.dev");
        long nuruk = productId(biz, "전통 누룩 500g");
        assertThat(call("POST", "/studio/promotions", login("creator@sotdam.dev"), Map.of("productId", nuruk, "title", "x", "discountKrw", 1000,
                "quantity", 1, "startsAt", Months.today().toString(), "endsAt", Months.today().plusDays(5).toString())).status()).isEqualTo(403);
        JsonNode promo = ok(call("POST", "/studio/promotions", biz, Map.of("productId", nuruk, "title", "누룩 2,000원 할인", "discountKrw", 2_000, "minQty", 1,
                "quantity", 1, "startsAt", Months.today().toString(), "endsAt", Months.today().plusDays(5).toString())));
        long id = promo.get("id").asLong();
        assertThat(promo.get("status").asText()).isEqualTo("PENDING");
        assertThat(call("POST", "/promotions/" + id + "/claim", user, null).status()).isEqualTo(409); // 승인 전
        ok(call("POST", "/master/promotions/" + id + "/approve", master, null));
        JsonNode listed = ok(call("GET", "/promotions?recipeId=" + recipeId("home-makgeolli"), user, null));
        assertThat(listed.toString()).contains("누룩 2,000원 할인");

        long coupon = ok(call("POST", "/promotions/" + id + "/claim", user, null)).get("id").asLong();
        Res again = call("POST", "/promotions/" + id + "/claim", user, null);
        assertThat(again.status()).isEqualTo(409);
        assertThat(again.body().get("code").asText()).isEqualTo("CONFLICT");
        Res sold = call("POST", "/promotions/" + id + "/claim", free, null);
        assertThat(sold.status()).isEqualTo(409);
        assertThat(sold.body().get("code").asText()).isEqualTo("SOLD_OUT");
        assertThat(ok(call("GET", "/me/coupons", user, null)).size()).isGreaterThanOrEqualTo(1);

        // 남의 쿠폰은 못 씀
        assertThat(call("POST", "/payments/checkout", free, Map.of("kind", "ORDER", "items", List.of(Map.of("productId", nuruk, "qty", 1)),
                "couponIds", List.of(coupon))).status()).isEqualTo(404);
        long promoBefore = account("REVENUE:PROMO_FEE");
        // 9,000 × 2 − 2,000 = 16,000 → 성과 수수료 5% = 800(공급가 727)
        JsonNode done = pay(user, Map.of("kind", "ORDER", "items", List.of(Map.of("productId", nuruk, "qty", 2)), "couponIds", List.of(coupon)), 16_000);
        assertThat(account("REVENUE:PROMO_FEE") - promoBefore).isEqualTo(Math.round(800 / 1.1));
        assertThat(imbalance()).isZero();
        assertThat(jdbc.queryForObject("select order_no from coupons where id = ?", String.class, coupon)).isEqualTo(done.get("orderNo").asText());
        assertThat(jdbc.queryForObject("select description from earning_lines where ref = (select concat('ORDER:', max(id)) from shop_orders)", String.class))
                .contains("판촉 쿠폰 성과 수수료 800원");
        assertThat(call("POST", "/payments/checkout", user, Map.of("kind", "ORDER", "items", List.of(Map.of("productId", nuruk, "qty", 1)),
                "couponIds", List.of(coupon))).status()).isEqualTo(409); // 이미 씀

        JsonNode report = ok(call("GET", "/studio/promotions/" + id + "/report", biz, null));
        assertThat(report.get("claims").asLong()).isEqualTo(1);
        assertThat(report.get("redemptions").asLong()).isEqualTo(1);
        assertThat(report.get("salesKrw").asLong()).isEqualTo(16_000);
        assertThat(report.get("feeKrw").asLong()).isEqualTo(800);
        assertThat(report.get("impressions").asLong()).isPositive();
        assertThat(report.get("roas").asDouble()).isEqualTo(Math.round(16_000 * 100.0 / 2_800) / 100.0);

        // 구매자 리뷰(산 사람만, 1인 1개)
        assertThat(call("POST", "/products/" + nuruk + "/reviews", login("baker@sotdam.dev"), Map.of("rating", 5, "text", "아직 안 샀지만 좋아 보여요")).status()).isEqualTo(403);
        JsonNode rv = ok(call("POST", "/products/" + nuruk + "/reviews", user, Map.of("rating", 4, "text", "향이 좋고 막걸리가 잘 됐어요")));
        assertThat(rv.get("tester").asBoolean()).isFalse();
        assertThat(call("POST", "/products/" + nuruk + "/reviews", user, Map.of("rating", 4, "text", "한 번 더 남겨 볼게요")).status()).isEqualTo(409);

        // 결제 취소 → 쿠폰 되돌림, 원장 균형
        ok(call("POST", "/master/payments/" + done.get("orderNo").asText() + "/cancel", master, Map.of("reason", "테스트 취소")));
        assertThat(jdbc.queryForObject("select used_at from coupons where id = ?", java.sql.Timestamp.class, coupon)).isNull();
        assertThat(imbalance()).isZero();
    }

    // ───────── 4. 협찬 ─────────

    @Test @Order(4)
    void 협찬_지원_수락402_결제_제출_검수_정산85_기한환불() throws Exception {
        String biz = login("business@sotdam.dev"), creator = login("creator@sotdam.dev"), baker = login("baker@sotdam.dev"), master = login("master@sotdam.dev");
        JsonNode brief = ok(call("POST", "/studio/briefs", biz, Map.of("title", "겨울 누룩빵 레시피", "description", "누룩으로 굽는 빵을 찾아요",
                "category", "BAKING", "feeKrw", 110_000, "slots", 2, "applyBy", Months.today().plusDays(7).toString(),
                "deliverBy", Months.today().plusDays(20).toString(), "requirements", List.of("사진 6장"))));
        long briefId = brief.get("id").asLong();
        assertThat(call("POST", "/studio/briefs/" + briefId + "/apply", biz, Map.of("pitch", "x", "sampleRecipeIds", List.of())).status()).isEqualTo(403);
        long app = ok(call("POST", "/studio/briefs/" + briefId + "/apply", creator, Map.of("pitch", "누룩빵을 여러 번 구워 봤어요",
                "sampleRecipeIds", List.of(recipeId("doenjang-stew"))))).get("id").asLong();
        assertThat(call("POST", "/studio/briefs/" + briefId + "/apply", creator, Map.of("pitch", "또", "sampleRecipeIds", List.of())).status()).isEqualTo(409);
        assertThat(notes("business@sotdam.dev", "SPONSOR_APPLICATION")).isPositive();

        Res accept = call("POST", "/studio/sponsor-applications/" + app + "/accept", biz, null);
        assertThat(accept.status()).isEqualTo(402);
        assertThat(accept.body().get("code").asText()).isEqualTo("PAYMENT_REQUIRED");
        assertThat(ok(call("GET", "/studio/briefs/" + briefId + "/applications", biz, null)).get(0).get("status").asText()).isEqualTo("ACCEPTED_UNPAID");
        assertThat(call("POST", "/payments/checkout", biz, Map.of("kind", "SPONSORSHIP", "applicationId", app, "returnTo", "app")).status()).isEqualTo(422);
        pay(biz, Map.of("kind", "SPONSORSHIP", "applicationId", app), 110_000);
        long supply = Math.round(110_000 / 1.1);
        assertThat(account("DEFERRED_REVENUE:SPONSORSHIP")).isEqualTo(supply);
        JsonNode mine = ok(call("GET", "/studio/my-sponsorships", creator, null));
        assertThat(mine.get(0).get("status").asText()).isEqualTo("ACCEPTED");

        // 협찬 레시피 작성 → 제출 → 검수 통과 → COMPLETED, 85%
        long rid = ok(call("POST", "/studio/recipes", creator, Map.of("title", "누룩 깜파뉴", "category", "BAKING",
                "ingredients", List.of(Map.of("name", "강력분", "household", "3컵"), Map.of("name", "누룩", "household", "2숟가락")),
                "steps", List.of(Map.of("order", 1, "text", "누룩을 물에 불려 반죽에 섞어요."))))).get("id").asLong();
        JsonNode delivered = ok(call("POST", "/studio/my-sponsorships/" + app + "/deliver", creator, Map.of("recipeId", rid)));
        assertThat(delivered.get("status").asText()).isEqualTo("DELIVERED");
        assertThat(delivered.get("deliveredRecipe").get("sponsor").get("label").asText()).isEqualTo("광고");
        ok(call("POST", "/studio/recipes/" + rid + "/submit", creator, null));
        assertThat(call("POST", "/master/moderation/" + rid + "/approve", master, Map.of("verified", false)).status()).isEqualTo(204);
        assertThat(ok(call("GET", "/studio/my-sponsorships", creator, null)).get(0).get("status").asText()).isEqualTo("COMPLETED");
        long share = Math.round(supply * 0.85);
        assertThat(jdbc.queryForObject("select amount from earning_lines where stream = 'SPONSORSHIP' and payee_id = ?", Long.class, uid("creator@sotdam.dev")))
                .isEqualTo(share);
        assertThat(account("REVENUE:SPONSORSHIP_FEE")).isEqualTo(supply - share);
        assertThat(account("DEFERRED_REVENUE:SPONSORSHIP")).isZero();
        JsonNode detail = ok(call("GET", "/recipes/" + rid, null, null));
        assertThat(detail.get("sponsor").get("label").asText()).isEqualTo("광고");
        assertThat(detail.get("sponsor").get("brand").asText()).isEqualTo("솔뫼 양조장");
        assertThat(detail.get("sponsor").get("briefId").asLong()).isEqualTo(briefId);
        assertThat(ok(call("GET", "/recipes?q=" + enc("깜파뉴"), null, null)).get("items").get(0).has("sponsor")).isTrue();
        assertThat(ok(call("GET", "/recipes?q=" + enc("깜파뉴") + "&sponsored=false", null, null)).get("items").size()).isZero();
        assertThat(imbalance()).isZero();

        // 두 번째 크리에이터: 결제 후 기한까지 미제출 → 스케줄러 환불(REFUND)
        long app2 = ok(call("POST", "/studio/briefs/" + briefId + "/apply", baker, Map.of("pitch", "빵 전문이에요", "sampleRecipeIds", List.of()))).get("id").asLong();
        assertThat(call("POST", "/studio/sponsor-applications/" + app2 + "/accept", biz, null).status()).isEqualTo(402);
        pay(biz, Map.of("kind", "SPONSORSHIP", "applicationId", app2), 110_000);
        assertThat(sponsorController.refundOverdue(Months.today())).isZero(); // 아직 기한 전
        assertThat(sponsorController.refundOverdue(Months.today().plusDays(21))).isEqualTo(1);
        assertThat(ok(call("GET", "/studio/my-sponsorships", baker, null)).get(0).get("status").asText()).isEqualTo("CANCELED");
        assertThat(jdbc.queryForObject("select count(*) from ledger_entries where ref like 'REFUND:%' and account = 'DEFERRED_REVENUE:SPONSORSHIP'", Long.class)).isPositive();
        assertThat(account("DEFERRED_REVENUE:SPONSORSHIP")).isZero();
        assertThat(imbalance()).isZero();
        assertThat(ok(call("GET", "/master/sponsorships", master, null)).size()).isGreaterThanOrEqualTo(2);
    }

    // ───────── 5. 체험단 ─────────

    @Test @Order(5)
    void 체험단_지원_선정_배송지는_브랜드만_리뷰표시_삭제() throws Exception {
        String biz = login("business@sotdam.dev"), user = login("user@sotdam.dev"), free = login("free@sotdam.dev");
        long cloth = productId(biz, "면보·발효통 세트");
        long id = ok(call("POST", "/studio/tester-campaigns", biz, Map.of("productId", cloth, "title", "면보 체험단", "description", "써 보고 리뷰해 주세요",
                "slots", 1, "applyBy", Months.today().plusDays(3).toString(), "reviewBy", Months.today().plusDays(10).toString(),
                "questions", List.of("무엇을 빚고 싶나요?")))).get("id").asLong();
        assertThat(call("POST", "/tester-campaigns/" + id + "/apply", user, Map.of("answers", List.of())).status()).isEqualTo(422);
        long a1 = ok(call("POST", "/tester-campaigns/" + id + "/apply", user, Map.of("answers", List.of("식혜요")))).get("id").asLong();
        long a2 = ok(call("POST", "/tester-campaigns/" + id + "/apply", free, Map.of("answers", List.of("막걸리요")))).get("id").asLong();
        assertThat(call("POST", "/tester-campaigns/" + id + "/apply", user, Map.of("answers", List.of("또"))).status()).isEqualTo(409);
        assertThat(call("POST", "/studio/tester-campaigns/" + id + "/select", biz, Map.of("applicationIds", List.of(a1, a2))).status()).isEqualTo(422); // 1명 모집
        ok(call("POST", "/studio/tester-campaigns/" + id + "/select", biz, Map.of("applicationIds", List.of(a1))));
        assertThat(notes("user@sotdam.dev", "TESTER_SELECTED")).isEqualTo(1);
        assertThat(call("PUT", "/me/tester-applications/" + a2 + "/shipping", free, Map.of("name", "이초보", "phone", "010-1111-2222", "address", "서울")).status())
                .isEqualTo(409); // 미선정
        ok(call("PUT", "/me/tester-applications/" + a1 + "/shipping", user, Map.of("name", "김요리", "phone", "010-1234-5678", "address", "서울시 테스트구 1길 2")));

        // 배송지: 그 브랜드만(다른 사업자·크리에이터·공개 조회에는 없음)
        assertThat(ok(call("GET", "/studio/tester-campaigns/" + id + "/applicants", biz, null)).toString()).contains("테스트구");
        assertThat(call("GET", "/studio/tester-campaigns/" + id + "/applicants", login("nuruk@sotdam.dev"), null).status()).isEqualTo(404);
        assertThat(call("GET", "/studio/tester-campaigns/" + id + "/applicants", login("creator@sotdam.dev"), null).status()).isEqualTo(403);
        assertThat(ok(call("GET", "/tester-campaigns/" + id, free, null)).toString()).doesNotContain("테스트구");
        assertThat(ok(call("GET", "/master/tester-campaigns", login("master@sotdam.dev"), null)).toString()).doesNotContain("테스트구");

        JsonNode rv = ok(call("POST", "/me/tester-applications/" + a1 + "/review", user, Map.of("rating", 5, "text", "면보가 촘촘해서 거르기 편했어요")));
        assertThat(rv.get("tester").asBoolean()).isTrue();
        JsonNode reviews = ok(call("GET", "/products/" + cloth + "/reviews", null, null));
        assertThat(reviews.get("items").get(0).get("tester").asBoolean()).isTrue();
        assertThat(ok(call("GET", "/products/" + cloth, null, null)).get("reviewCount").asInt()).isEqualTo(1);
        assertThat(notes("business@sotdam.dev", "PRODUCT_REVIEWED")).isPositive();

        // 리뷰 기한 30일 뒤 배송지 삭제
        assertThat(testerService.purgeShipping(Months.today().plusDays(40))).isZero();
        assertThat(testerService.purgeShipping(Months.today().plusDays(41))).isPositive();
        assertThat(jdbc.queryForObject("select ship_address from tester_applications where id = ?", String.class, a1)).isNull();
    }

    // ───────── 6. 입점 심사 ─────────

    @Test @Order(6)
    void 새상품은_심사대기_승인후_공개() throws Exception {
        String biz = login("business@sotdam.dev"), master = login("master@sotdam.dev");
        JsonNode p = ok(call("POST", "/studio/products", biz, Map.of("title", "옹기 발효 항아리 3L", "category", "KITCHENWARE", "priceKrw", 45_000, "stock", 5)));
        long id = p.get("id").asLong();
        assertThat(p.get("reviewStatus").asText()).isEqualTo("PENDING_REVIEW");
        assertThat(ok(call("GET", "/products", null, null)).toString()).doesNotContain("옹기 발효 항아리");
        assertThat(call("GET", "/products/" + id, null, null).status()).isEqualTo(404);
        assertThat(call("POST", "/payments/checkout", login("user@sotdam.dev"), Map.of("kind", "ORDER", "items", List.of(Map.of("productId", id, "qty", 1))))
                .status()).isEqualTo(404);
        assertThat(ok(call("GET", "/master/products/pending", master, null)).toString()).contains("옹기 발효 항아리");
        assertThat(call("POST", "/master/products/" + id + "/review", master, Map.of("approve", false)).status()).isEqualTo(422); // 반려 사유 필요
        assertThat(ok(call("POST", "/master/products/" + id + "/review", master, Map.of("approve", true))).get("reviewStatus").asText()).isEqualTo("APPROVED");
        assertThat(ok(call("GET", "/products", null, null)).toString()).contains("옹기 발효 항아리");
        assertThat(call("POST", "/master/products/" + id + "/review", master, Map.of("approve", true)).status()).isEqualTo(409);
    }

    // ───────── 7. 문맥 타기팅 ─────────

    @Test @Order(7)
    void 캠페인_문맥타기팅_맞는레시피에서_우선노출() throws Exception {
        String biz = login("business@sotdam.dev"), master = login("master@sotdam.dev");
        JsonNode c = ok(call("POST", "/studio/campaigns", biz, Map.of("name", "이탈리아 요리 캠페인", "placement", "RECIPE_INGREDIENT", "billing", "CPM",
                "totalBudgetKrw", 100_000, "dailyBudgetKrw", 100_000, "startDate", Months.today().toString(), "endDate", Months.today().plusDays(10).toString(),
                "title", "파스타 치즈 할인", "targeting", Map.of("countries", List.of("it")))));
        long id = c.get("id").asLong();
        assertThat(c.get("targeting").get("countries").get(0).asText()).isEqualTo("IT");
        assertThat(call("POST", "/master/campaigns/" + id + "/approve", master, null).status()).isEqualTo(204);
        String free = login("free@sotdam.dev");
        Res hit = call("GET", "/ads/serve?placement=RECIPE_INGREDIENT&recipeId=" + recipeId("egg-yolk-carbonara"), free, null);
        assertThat(hit.status()).isEqualTo(200);
        assertThat(hit.body().get("campaignId").asLong()).isEqualTo(id);
        Res miss = call("GET", "/ads/serve?placement=RECIPE_INGREDIENT&recipeId=" + recipeId("doenjang-stew"), free, null);
        assertThat(miss.body() == null || miss.body().get("campaignId").asLong() != id).isTrue();
    }

    // ───────── 8. 브랜드 분석 ─────────

    @Test @Order(8)
    void 브랜드분석_채널별_집행액_등급() throws Exception {
        String biz = login("business@sotdam.dev");
        JsonNode in = ok(call("GET", "/studio/brand-insights", biz, null));
        Map<String, Long> ch = new HashMap<>();
        in.get("byChannel").forEach(n -> ch.put(n.get("channel").asText(), n.get("krw").asLong()));
        assertThat(ch.get("SPONSORSHIP")).isEqualTo(110_000); // 환불된 두 번째 협찬은 빠짐
        assertThat(ch.get("TESTER")).isEqualTo(24_000);       // 선정 1명 × 면보 세트 가격
        assertThat(ch).containsKeys("ADS", "PROMOTION", "B2B");
        assertThat(in.get("yearSpendKrw").asLong()).isEqualTo(ch.values().stream().mapToLong(Long::longValue).sum());
        assertThat(in.get("tier").asText()).isEqualTo(BrandInsightService.tierOf(in.get("yearSpendKrw").asLong()));
        assertThat(in.get("funnel").has("impressions")).isTrue();
        assertThat(BrandInsightService.tierOf(10_000_000)).isEqualTo("ROYAL");
        assertThat(BrandInsightService.tierOf(3_000_000)).isEqualTo("GOLD");
        assertThat(BrandInsightService.tierOf(2_999_999)).isEqualTo("STANDARD");
        assertThat(call("GET", "/studio/brand-insights", login("creator@sotdam.dev"), null).status()).isEqualTo(403);
        assertThat(ok(call("GET", "/master/brands", login("master@sotdam.dev"), null)).toString()).contains("솔뫼 양조장");
        assertThat(imbalance()).isZero();
    }
}
