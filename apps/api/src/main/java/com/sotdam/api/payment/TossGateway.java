package com.sotdam.api.payment;

import com.sotdam.api.common.Json;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.Map;
import tools.jackson.databind.JsonNode;

/**
 * 토스페이먼츠 코어 API (https://docs.tosspayments.com/reference).
 * 인증: Basic base64(시크릿키 + ":"). 승인·빌링 결제에 Idempotency-Key = orderNo 를 붙여 재시도해도 이중 결제가 없게 한다.
 */
public class TossGateway implements PgGateway {
    private final String clientKey;
    private final String auth;
    private final String api;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public TossGateway(String clientKey, String secretKey, String api) {
        this.clientKey = clientKey;
        this.auth = "Basic " + Base64.getEncoder().encodeToString((secretKey + ":").getBytes(StandardCharsets.UTF_8));
        this.api = api.replaceAll("/$", "");
    }

    @Override public String provider() { return "TOSS"; }
    @Override public String clientKey() { return clientKey; }

    @Override
    public Approval confirm(String paymentKey, String orderNo, long amount) {
        return approval(call("POST", "/v1/payments/confirm", Map.of("paymentKey", paymentKey, "orderId", orderNo, "amount", amount), orderNo));
    }

    @Override
    public void cancel(String paymentKey, String reason) {
        call("POST", "/v1/payments/" + enc(paymentKey) + "/cancel", Map.of("cancelReason", reason), "cancel-" + paymentKey);
    }

    @Override
    public Approval get(String paymentKey) { return approval(call("GET", "/v1/payments/" + enc(paymentKey), null, null)); }

    @Override
    public String issueBillingKey(String authKey, String customerKey) {
        return call("POST", "/v1/billing/authorizations/issue", Map.of("authKey", authKey, "customerKey", customerKey), null).path("billingKey").asText();
    }

    @Override
    public Approval chargeBilling(String billingKey, String customerKey, String orderNo, long amount, String orderName) {
        return approval(call("POST", "/v1/billing/" + enc(billingKey),
                Map.of("customerKey", customerKey, "amount", amount, "orderId", orderNo, "orderName", orderName), orderNo));
    }

    private static Approval approval(JsonNode n) {
        String at = n.path("approvedAt").asText(null);
        return new Approval(n.path("paymentKey").asText(), n.path("status").asText(), n.path("method").asText(null),
                n.path("totalAmount").asLong(), at == null || at.isBlank() ? null : OffsetDateTime.parse(at).toInstant());
    }

    private static String enc(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

    private JsonNode call(String method, String path, Object body, String idempotencyKey) {
        try {
            var b = HttpRequest.newBuilder(URI.create(api + path)).timeout(Duration.ofSeconds(30))
                    .header("Authorization", auth).header("Content-Type", "application/json");
            if (idempotencyKey != null) b.header("Idempotency-Key", idempotencyKey);
            b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(Json.write(body)));
            HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            JsonNode n = res.body().isBlank() ? Json.MAPPER.createObjectNode() : Json.MAPPER.readTree(res.body());
            if (res.statusCode() / 100 != 2) throw new PgException(n.path("code").asText("PG_ERROR"), n.path("message").asText("결제사 오류"));
            return n;
        } catch (PgException e) {
            throw e;
        } catch (Exception e) {
            throw new PgException("PG_UNAVAILABLE", "결제사와 통신하지 못했어요");
        }
    }
}
