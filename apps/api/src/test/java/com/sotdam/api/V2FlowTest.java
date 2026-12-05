package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.common.Json;
import com.sotdam.api.payment.DevGateway;
import com.sotdam.api.payment.PaymentService;
import com.sotdam.api.payment.PgGateway;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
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
import tools.jackson.databind.JsonNode;

/** v2: 웹 결제(DEV PG) · 자동결제 갱신 · 앱스토어 영수증 확인 · 업로드 · 강의 · 비슷한 레시피 · 알림 — 실제 HTTP로 확인 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:v2flow;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY",
        "sotdam.billing.instant-web-checkout=false",
        "sotdam.storage.dir=target/test-uploads"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class V2FlowTest {
    @LocalServerPort int port;
    @Autowired PgGateway gateway;
    @Autowired PaymentService payments;
    final HttpClient http = HttpClient.newHttpClient();

    record Res(int status, JsonNode body) {}

    Res call(String method, String path, String token, Object body) throws Exception {
        var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + (path.startsWith("/files") ? "" : "/api/v1") + path))
                .header("Content-Type", "application/json");
        if (token != null) b.header("Authorization", "Bearer " + token);
        b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        JsonNode n = null;
        if (!r.body().isBlank() && r.headers().firstValue("Content-Type").orElse("").contains("json")) n = Json.MAPPER.readTree(r.body());
        return new Res(r.statusCode(), n);
    }

    HttpResponse<byte[]> rawGet(String absoluteUrl) throws Exception {
        String url = absoluteUrl.replace("http://localhost:8080", "http://localhost:" + port); // 파일 기본 주소는 설정값(8080)
        return http.send(HttpRequest.newBuilder(URI.create(url)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
    }

    Res upload(String token, String purpose, String filename, byte[] bytes) throws Exception {
        String boundary = "----sotdam" + UUID.randomUUID();
        var out = new ByteArrayOutputStream();
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"purpose\"\r\n\r\n" + purpose + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"" + filename + "\"\r\nContent-Type: application/octet-stream\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(bytes);
        out.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/uploads"))
                .header("Content-Type", "multipart/form-data; boundary=" + boundary).header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray())).build();
        HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
        return new Res(r.statusCode(), r.body().isBlank() ? null : Json.MAPPER.readTree(r.body()));
    }

    String login(String email) throws Exception {
        return call("POST", "/auth/login", null, Map.of("email", email, "password", "sotdam1234!")).body().get("accessToken").asText();
    }

    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 'I', 'H', 'D', 'R', 0, 0, 0, 1};
    static final byte[] MP4 = {0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 2, 0, 'i', 's', 'o', 'm'};

    long productId(String title) throws Exception {
        for (JsonNode p : call("GET", "/products", null, null).body()) if (p.get("title").asText().equals(title)) return p.get("id").asLong();
        throw new AssertionError(title);
    }

    long stock(String token, String title) throws Exception {
        for (JsonNode p : call("GET", "/studio/products", token, null).body()) if (p.get("title").asText().equals(title)) return p.get("stock").asLong();
        throw new AssertionError(title);
    }

    long imbalance(String master) throws Exception { return call("GET", "/master/ledger/check", master, null).body().get("imbalance").asLong(); }

    @Test @Order(1)
    void 웹_주문_결제_승인_멱등_취소() throws Exception {
        String u = login("user@sotdam.dev"), biz = login("business@sotdam.dev"), m = login("master@sotdam.dev");
        long nuruk = productId("전통 누룩 500g");
        long before = stock(biz, "전통 누룩 500g");
        Map<String, Object> req = Map.of("kind", "ORDER", "items", List.of(Map.of("productId", nuruk, "qty", 1)));

        JsonNode pi = call("POST", "/payments/checkout", u, req).body();
        assertThat(pi.get("status").asText()).isEqualTo("READY");
        assertThat(pi.get("provider").asText()).isEqualTo("DEV");
        assertThat(pi.get("mode").asText()).isEqualTo("PAYMENT");
        assertThat(pi.get("amountKrw").asLong()).isEqualTo(9_000);
        assertThat(pi.get("checkoutUrl").asText()).contains("/checkout/" + pi.get("orderNo").asText());
        assertThat(stock(biz, "전통 누룩 500g")).isEqualTo(before); // 결제 전에는 재고를 잡지 않는다
        String orderNo = pi.get("orderNo").asText(), t = pi.get("checkoutToken").asText();

        // 결제 페이지: 로그인 없이 토큰으로 / 토큰이 틀리면 거부
        assertThat(call("GET", "/payments/" + orderNo + "?t=" + URLEncoder.encode(t, StandardCharsets.UTF_8), null, null).status()).isEqualTo(200);
        assertThat(call("GET", "/payments/" + orderNo + "?t=1.bad", null, null).status()).isEqualTo(401);

        // 금액 위변조 → 실패, 의도는 FAILED
        Res bad = call("POST", "/payments/confirm", null, Map.of("orderNo", orderNo, "paymentKey", "dev_x", "amount", 100, "t", t));
        assertThat(bad.status()).isEqualTo(422);
        assertThat(bad.body().get("code").asText()).isEqualTo("PAYMENT_FAILED");
        assertThat(call("GET", "/payments/" + orderNo, u, null).body().get("status").asText()).isEqualTo("FAILED");
        assertThat(stock(biz, "전통 누룩 500g")).isEqualTo(before);

        // 새 의도 → 정상 승인(토큰만으로) → 같은 요청 재전송은 같은 결과
        pi = call("POST", "/payments/checkout", u, Map.of("kind", "ORDER", "items", List.of(Map.of("productId", nuruk, "qty", 1)), "returnTo", "app")).body();
        assertThat(pi.get("appReturnUrl").asText()).startsWith("sotdam://checkout-result?orderNo=");
        orderNo = pi.get("orderNo").asText(); t = pi.get("checkoutToken").asText();
        Map<String, Object> ok = Map.of("orderNo", orderNo, "paymentKey", "dev_ok_1", "amount", 9_000, "t", t);
        JsonNode done = call("POST", "/payments/confirm", null, ok).body();
        assertThat(done.get("status").asText()).isEqualTo("DONE");
        assertThat(done.get("resultId").asLong()).isPositive();
        assertThat(call("POST", "/payments/confirm", null, ok).body().get("status").asText()).isEqualTo("DONE");
        assertThat(stock(biz, "전통 누룩 500g")).isEqualTo(before - 1);
        assertThat(call("GET", "/me/orders", u, null).body().get(0).get("paymentOrderNo").asText()).isEqualTo(orderNo);
        assertThat(imbalance(m)).isZero();

        // 알림: 구매자 ORDER_PAID, 판매자 NEW_ORDER
        assertThat(call("GET", "/me/notifications", u, null).body().get("items").findValuesAsString("type")).contains("ORDER_PAID");
        assertThat(call("GET", "/me/notifications", biz, null).body().get("items").findValuesAsString("type")).contains("NEW_ORDER");

        // 운영자 취소 → 재고 복구, 원장 균형, 판매자 수익 회수
        JsonNode canceled = call("POST", "/master/payments/" + orderNo + "/cancel", m, Map.of("reason", "고객 요청")).body();
        assertThat(canceled.get("status").asText()).isEqualTo("CANCELED");
        assertThat(stock(biz, "전통 누룩 500g")).isEqualTo(before);
        assertThat(call("GET", "/me/orders", u, null).body().get(0).get("status").asText()).isEqualTo("CANCELED");
        assertThat(imbalance(m)).isZero();
        assertThat(call("POST", "/master/payments/" + orderNo + "/cancel", m, Map.of("reason", "다시")).status()).isEqualTo(409);
        assertThat(call("GET", "/master/payments?status=CANCELED", m, null).body().get("total").asLong()).isGreaterThanOrEqualTo(1);
    }

    @Test @Order(2)
    void 앱은_디지털상품을_웹결제로_못산다() throws Exception {
        String u = login("free@sotdam.dev");
        Res r = call("POST", "/payments/checkout", u, Map.of("kind", "SUBSCRIPTION", "plan", "PLUS", "period", "MONTHLY", "returnTo", "app"));
        assertThat(r.status()).isEqualTo(422);
    }

    @Test @Order(3)
    void 웹구독_자동결제_갱신과_실패_유예_만료() throws Exception {
        String u = login("free@sotdam.dev"), m = login("master@sotdam.dev");
        JsonNode pi = call("POST", "/payments/checkout", u, Map.of("kind", "SUBSCRIPTION", "plan", "PLUS", "period", "MONTHLY")).body();
        assertThat(pi.get("mode").asText()).isEqualTo("BILLING");
        assertThat(pi.get("successUrl").asText()).contains("mode=billing");
        JsonNode done = call("POST", "/payments/billing/confirm", u, Map.of("orderNo", pi.get("orderNo").asText(), "authKey", "dev_auth_1",
                "customerKey", pi.get("customerKey").asText())).body();
        assertThat(done.get("status").asText()).isEqualTo("DONE");
        JsonNode sub = call("GET", "/me/subscription", u, null).body();
        assertThat(sub.get("plan").asText()).isEqualTo("PLUS");
        assertThat(sub.get("status").asText()).isEqualTo("ACTIVE");
        Instant end1 = Instant.parse(sub.get("currentPeriodEnd").asText());

        // 갱신 성공: 기간이 이어 붙는다(앞당겨 결제해도 하루를 잃지 않음)
        assertThat(payments.runRenewals(end1.minusSeconds(3600))).isEqualTo(1);
        Instant end2 = Instant.parse(call("GET", "/me/subscription", u, null).body().get("currentPeriodEnd").asText());
        assertThat(end2).isAfter(end1.plusSeconds(27L * 86400));
        assertThat(call("GET", "/me/notifications", u, null).body().get("items").findValuesAsString("type")).contains("SUBSCRIPTION_RENEWED");

        // 갱신 실패 3번: 하루씩 유예 → 만료
        DevGateway dev = (DevGateway) gateway;
        Instant now = end2.minusSeconds(3600);
        for (int i = 1; i <= 3; i++) {
            dev.failNextCharge.set(true);
            assertThat(payments.runRenewals(now)).isEqualTo(1);
            JsonNode s = call("GET", "/me/subscription", u, null).body();
            if (i < 3) {
                assertThat(s.get("plan").asText()).isEqualTo("PLUS"); // 유예 중에는 계속 이용
                now = Instant.parse(s.get("currentPeriodEnd").asText()).minusSeconds(60);
            } else {
                assertThat(s.get("plan").asText()).isEqualTo("FREE");
            }
        }
        assertThat(imbalance(m)).isZero();
    }

    @Test @Order(4)
    void 앱스토어_영수증_확인() throws Exception {
        String u = login("user@sotdam.dev"), f = login("free@sotdam.dev");
        long kimchi = call("GET", "/recipes/kimchi-fried-rice", u, null).body().get("id").asLong();
        long duck = call("GET", "/recipes/pan-seared-duck-breast", u, null).body().get("id").asLong();
        assertThat(call("GET", "/billing/store-products", null, null).body().get("priceTiers").toString()).contains("4900");

        Map<String, Object> tip = Map.of("kind", "TIP", "targetId", kimchi, "channel", "APPLE", "productId", "sotdam_tip_3000", "storeTransactionId", "txn-tip-1");
        long id = call("POST", "/purchases", u, tip).body().get("purchaseId").asLong();
        assertThat(call("POST", "/purchases", u, tip).body().get("purchaseId").asLong()).isEqualTo(id); // 멱등
        assertThat(call("POST", "/purchases", f, tip).status()).isEqualTo(403); // 남의 거래

        // 가격 단계가 대상 가격과 다르면 거부
        Res wrong = call("POST", "/purchases", f, Map.of("kind", "RECIPE", "targetId", duck, "channel", "GOOGLE", "productId", "sotdam_recipe_5900", "storeTransactionId", "txn-x"));
        assertThat(wrong.status()).isEqualTo(422);

        // 웹훅이 먼저 오고 앱 확정이 나중에 와도 짝지어진다
        long freeId = call("GET", "/me", f, null).body().get("id").asLong();
        var hook = Map.of("event", Map.of("type", "NON_RENEWING_PURCHASE", "app_user_id", String.valueOf(freeId), "product_id", "sotdam_recipe_4900",
                "store", "PLAY_STORE", "price_in_purchased_currency", 4900, "currency", "KRW", "transaction_id", "gpa-1", "purchased_at_ms", System.currentTimeMillis()));
        var req = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/billing/webhooks/revenuecat"))
                .header("Content-Type", "application/json").header("Authorization", "Bearer dev-revenuecat-secret")
                .POST(HttpRequest.BodyPublishers.ofString(Json.write(hook))).build();
        assertThat(http.send(req, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
        Res claim = call("POST", "/purchases", f, Map.of("kind", "RECIPE", "targetId", duck, "channel", "GOOGLE", "productId", "sotdam_recipe_4900", "storeTransactionId", "gpa-1"));
        assertThat(claim.status()).isEqualTo(200);
        assertThat(call("GET", "/recipes/pan-seared-duck-breast", f, null).body().get("locked").asBoolean()).isFalse();
    }

    @Test @Order(5)
    void 업로드_형식검사와_서명URL_요리기록() throws Exception {
        String c = login("creator@sotdam.dev"), u = login("user@sotdam.dev"), f = login("free@sotdam.dev");
        JsonNode cover = upload(c, "RECIPE_COVER", "a.png", PNG).body();
        assertThat(cover.get("contentType").asText()).isEqualTo("image/png");
        HttpResponse<byte[]> img = rawGet(cover.get("url").asText());
        assertThat(img.statusCode()).isEqualTo(200);
        assertThat(img.headers().firstValue("Content-Type").orElse("")).isEqualTo("image/png");

        assertThat(upload(u, "RECIPE_COVER", "a.png", PNG).status()).isEqualTo(403);      // 스튜디오 전용 용도
        assertThat(upload(u, "COOK_PHOTO", "a.png", "not an image".getBytes()).status()).isEqualTo(422); // 확장자만 png

        JsonNode photo = upload(u, "COOK_PHOTO", "dish.png", PNG).body();
        String url = photo.get("url").asText();
        assertThat(url).contains("sig=");
        assertThat(rawGet(url).statusCode()).isEqualTo(200);
        assertThat(rawGet(url.substring(0, url.indexOf('?'))).statusCode()).isEqualTo(404); // 서명 없이는 안 열림

        long kimchi = call("GET", "/recipes/kimchi-fried-rice", u, null).body().get("id").asLong();
        JsonNode log = call("POST", "/me/cooks", u, Map.of("recipeId", kimchi, "rating", 5, "photoUploadId", photo.get("id").asText())).body();
        assertThat(log.get("photoUrl").asText()).contains("sig=");
        assertThat(call("GET", "/me/cooks", u, null).body().size()).isEqualTo(1);
        assertThat(call("POST", "/me/cooks", f, Map.of("recipeId", kimchi, "photoUploadId", photo.get("id").asText())).status()).isEqualTo(403);
    }

    @Test @Order(6)
    void 강의_권한과_재생() throws Exception {
        String c = login("creator@sotdam.dev"), m = login("master@sotdam.dev"), f = login("free@sotdam.dev");
        long knife = 0;
        for (JsonNode x : call("GET", "/classes", null, null).body()) if (x.get("title").asText().startsWith("기초 칼질")) knife = x.get("id").asLong();
        JsonNode anon = call("GET", "/classes/" + knife + "/lessons", null, null).body();
        assertThat(anon.get("access").asText()).isEqualTo("NONE");
        assertThat(anon.get("lessons").get(0).get("locked").asBoolean()).isFalse(); // 미리보기
        assertThat(anon.get("lessons").get(1).get("locked").asBoolean()).isTrue();
        long second = anon.get("lessons").get(1).get("id").asLong();
        Res locked = call("GET", "/classes/" + knife + "/lessons/" + second + "/play", login("baker@sotdam.dev"), null); // 구매·구독 없음
        assertThat(call("GET", "/classes/" + knife + "/lessons", f, null).body().get("access").asText()).isEqualTo("OWNED"); // 시드: 단품 구매
        assertThat(locked.status()).isEqualTo(403);
        assertThat(locked.body().get("code").asText()).isEqualTo("PLAN_REQUIRED");
        assertThat(call("GET", "/classes/" + knife + "/lessons", m, null).body().get("access").asText()).isEqualTo("MASTER");

        // 크리에이터가 영상 업로드 → 마스터 패스 회원이 서명 URL로 재생
        JsonNode video = upload(c, "LESSON_VIDEO", "l2.mp4", MP4).body();
        JsonNode saved = call("PUT", "/studio/classes/" + knife + "/lessons/" + second, c, Map.of("title", "채썰기", "minutes", 12, "preview", false,
                "videoUploadId", video.get("id").asText())).body();
        assertThat(saved.get("hasVideo").asBoolean()).isTrue();
        JsonNode play = call("GET", "/classes/" + knife + "/lessons/" + second + "/play", m, null).body();
        assertThat(play.get("kind").asText()).isEqualTo("MP4");
        assertThat(rawGet(play.get("url").asText()).statusCode()).isEqualTo(200);
        assertThat(call("PUT", "/studio/classes/" + knife + "/lessons/" + second, login("baker@sotdam.dev"), Map.of("title", "x", "minutes", 1)).status()).isEqualTo(403);
    }

    @Test @Order(7)
    void 비슷한_레시피와_오타검색() throws Exception {
        JsonNode sim = call("GET", "/recipes/kimchi-fried-rice/similar?size=3", null, null).body();
        assertThat(sim.size()).isEqualTo(3);
        sim.forEach(x -> {
            assertThat(x.get("slug").asText()).isNotEqualTo("kimchi-fried-rice");
            assertThat(x.get("adultOnly").asBoolean()).isFalse();
        });
        assertThat(call("GET", "/recipes?q=김치볶은밥", null, null).body().get("total").asLong()).isZero();
        assertThat(call("GET", "/recipes/suggest?q=김치볶은밥", null, null).body().findValuesAsString("slug")).contains("kimchi-fried-rice");
    }

    @Test @Order(8)
    void 토스_웹훅_취소는_조회로_다시_확인() throws Exception {
        String u = login("user@sotdam.dev"), m = login("master@sotdam.dev");
        long doenjang = call("GET", "/recipes/doenjang-stew", u, null).body().get("id").asLong();
        JsonNode pi = call("POST", "/payments/checkout", u, Map.of("kind", "TIP", "targetId", doenjang, "amountKrw", 5_000)).body();
        String key = "dev_tip_" + UUID.randomUUID();
        call("POST", "/payments/confirm", u, Map.of("orderNo", pi.get("orderNo").asText(), "paymentKey", key, "amount", 5_000));
        String body = Json.write(Map.of("eventType", "PAYMENT_STATUS_CHANGED", "data", Map.of("paymentKey", key, "status", "CANCELED")));
        var hook = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/billing/webhooks/toss"))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body)).build();

        http.send(hook, HttpResponse.BodyHandlers.ofString()); // 위조: PG 조회 결과는 DONE → 무시
        assertThat(call("GET", "/payments/" + pi.get("orderNo").asText(), u, null).body().get("status").asText()).isEqualTo("DONE");

        ((DevGateway) gateway).markCanceledAtPg(key);
        http.send(hook, HttpResponse.BodyHandlers.ofString());
        assertThat(call("GET", "/payments/" + pi.get("orderNo").asText(), u, null).body().get("status").asText()).isEqualTo("CANCELED");
        assertThat(imbalance(m)).isZero();
    }

    @Test @Order(9)
    void 파트너프로는_결제후_켜지고_알림함_읽음() throws Exception {
        String b = login("business@sotdam.dev");
        assertThat(call("PUT", "/studio/settings", b, Map.of("partnerPro", true)).status()).isEqualTo(402);
        JsonNode pi = call("POST", "/payments/checkout", b, Map.of("kind", "PARTNER_PRO")).body();
        assertThat(pi.get("amountKrw").asLong()).isEqualTo(53_900);
        call("POST", "/payments/confirm", b, Map.of("orderNo", pi.get("orderNo").asText(), "paymentKey", "dev_pp", "amount", 53_900));
        assertThat(call("GET", "/studio/settings", b, null).body().get("partnerPro").asBoolean()).isTrue();

        assertThat(call("POST", "/me/devices", b, Map.of("token", "ExponentPushToken[test]", "platform", "IOS", "provider", "EXPO")).status()).isEqualTo(204);
        assertThat(call("GET", "/me/notifications/unread", b, null).body().get("count").asLong()).isPositive();
        call("POST", "/me/notifications/read", b, Map.of("ids", List.of()));
        assertThat(call("GET", "/me/notifications/unread", b, null).body().get("count").asLong()).isZero();
    }
}
