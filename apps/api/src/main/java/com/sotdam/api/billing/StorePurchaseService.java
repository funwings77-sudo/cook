package com.sotdam.api.billing;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.recipe.RecipeRepository;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

/**
 * 앱 인앱결제 단품 확정.
 * 스토어 상품은 '가격 단계'(sotdam_recipe_4900)라 어떤 레시피를 샀는지는 앱이 알려 준다(targetId).
 * 서버는 그 거래가 정말 이 사용자의 것인지 ① 이미 받은 RevenueCat 웹훅 영수증 ② RevenueCat REST 조회로 확인하고,
 * 상품 가격 단계가 대상 가격과 같을 때만 구매를 만든다. 같은 거래는 한 번만 쓸 수 있다.
 */
@Service
public class StorePurchaseService {
    private static final Logger log = LoggerFactory.getLogger(StorePurchaseService.class);

    private final StoreReceipt.Repo receipts;
    private final PurchaseRepository purchases;
    private final BillingService billing;
    private final RecipeRepository recipes;
    private final ClassCourseRepository classes;
    private final String rcSecret;
    private final String rcApi;
    private final boolean trustInDev;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public StorePurchaseService(StoreReceipt.Repo receipts, PurchaseRepository purchases, BillingService billing, RecipeRepository recipes,
                                ClassCourseRepository classes, @Value("${sotdam.revenuecat.secret-key:}") String rcSecret,
                                @Value("${sotdam.revenuecat.api-url}") String rcApi, @Value("${sotdam.revenuecat.trust-unverified-in-dev}") boolean trustInDev) {
        this.receipts = receipts;
        this.purchases = purchases;
        this.billing = billing;
        this.recipes = recipes;
        this.classes = classes;
        this.rcSecret = rcSecret;
        this.rcApi = rcApi.replaceAll("/$", "");
        this.trustInDev = trustInDev;
    }

    public record Claim(String kind, long targetId, Long amountKrw, String channel, String productId, String storeTransactionId) {}

    public static ApiException pending() {
        return new ApiException(HttpStatus.CONFLICT, "PENDING_VERIFICATION", "스토어 결제를 확인하는 중이에요. 잠시 뒤 자동으로 반영돼요");
    }

    @Transactional
    public Purchase claim(long userId, Claim c) {
        if (!"APPLE".equals(c.channel()) && !"GOOGLE".equals(c.channel())) throw ApiException.invalid("channel은 APPLE 또는 GOOGLE이에요");
        if (c.storeTransactionId() == null || c.storeTransactionId().isBlank()) throw ApiException.invalid("storeTransactionId가 필요해요");
        Object[] parsed = PlanCatalog.parseOneTime(c.productId());
        if (parsed == null) throw ApiException.invalid("알 수 없는 스토어 상품이에요: " + c.productId());
        String kind = (String) parsed[0];
        long tier = (long) parsed[1];
        if (!kind.equals(c.kind())) throw ApiException.invalid("상품 종류가 맞지 않아요");

        var done = purchases.findByChannelAndExternalId(c.channel(), c.storeTransactionId());
        if (done.isPresent()) {
            if (done.get().getUserId() != userId) throw ApiException.forbidden("다른 계정의 거래예요");
            return done.get(); // 재전송 멱등
        }

        StoreReceipt r = receipts.findByChannelAndTransactionId(c.channel(), c.storeTransactionId())
                .or(() -> verifyRemote(userId, c, tier))
                .orElseThrow(StorePurchaseService::pending);
        if (r.getUserId() != userId) throw ApiException.forbidden("다른 계정의 거래예요");
        if (!r.getProductId().equalsIgnoreCase(c.productId())) throw ApiException.invalid("거래의 상품이 맞지 않아요");
        if (r.getPurchaseId() != null) throw ApiException.conflict("이미 사용한 거래예요");

        switch (kind) {
            case "RECIPE" -> {
                Long price = recipes.findById(c.targetId()).map(x -> x.getPriceKrw()).orElseThrow(() -> ApiException.notFound("레시피"));
                if (price == null || price != tier) throw ApiException.invalid("상품 가격(" + tier + "원)이 레시피 가격과 달라요");
            }
            case "CLASS" -> {
                long price = classes.findById(c.targetId()).map(x -> x.getPriceKrw()).orElseThrow(() -> ApiException.notFound("클래스"));
                if (price != tier) throw ApiException.invalid("상품 가격(" + tier + "원)이 클래스 가격과 달라요");
            }
            case "TIP" -> {
                if (c.amountKrw() != null && c.amountKrw() != tier) throw ApiException.invalid("응원 금액이 상품 가격과 달라요");
            }
            default -> throw ApiException.invalid("알 수 없는 상품 종류예요");
        }
        Purchase p = billing.purchase(userId, kind, c.targetId(), "TIP".equals(kind) ? tier : null, c.channel(), c.storeTransactionId(), tier);
        r.setPurchaseId(p.getId());
        return p;
    }

    /** 웹훅으로 받은 단품 거래를 영수증으로 남긴다(앱의 확정 요청과 순서가 바뀌어도 된다) */
    @Transactional
    public void recordWebhookReceipt(long userId, String channel, String productId, String transactionId, Long amount, Instant purchasedAt) {
        Object[] parsed = PlanCatalog.parseOneTime(productId);
        if (parsed == null || transactionId == null) { log.warn("알 수 없는 단품 상품 웹훅: {}", productId); return; }
        if (receipts.findByChannelAndTransactionId(channel, transactionId).isPresent()) return;
        StoreReceipt r = new StoreReceipt();
        r.setChannel(channel); r.setTransactionId(transactionId); r.setUserId(userId); r.setProductId(productId.toLowerCase());
        r.setAmount(amount == null ? (long) parsed[1] : amount); r.setPurchasedAt(purchasedAt); r.setVerifiedBy("WEBHOOK");
        try { receipts.saveAndFlush(r); } catch (DataIntegrityViolationException dup) { /* 동시에 들어온 같은 거래 */ }
    }

    /** RevenueCat REST로 확인. 키가 없으면 dev 신뢰 옵션일 때만 승인 */
    private Optional<StoreReceipt> verifyRemote(long userId, Claim c, long tier) {
        String verifiedBy = null;
        Instant purchasedAt = Instant.now();
        if (!rcSecret.isBlank()) {
            try {
                var req = HttpRequest.newBuilder(URI.create(rcApi + "/v1/subscribers/" + URLEncoder.encode(String.valueOf(userId), StandardCharsets.UTF_8)))
                        .timeout(Duration.ofSeconds(8)).header("Authorization", "Bearer " + rcSecret).header("Accept", "application/json").GET().build();
                HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
                if (res.statusCode() == 200) {
                    JsonNode list = Json.MAPPER.readTree(res.body()).path("subscriber").path("non_subscriptions").path(c.productId());
                    for (JsonNode t : list) {
                        if (c.storeTransactionId().equals(t.path("store_transaction_id").asText())) {
                            String store = t.path("store").asText();
                            boolean storeOk = ("APPLE".equals(c.channel()) && "app_store".equals(store)) || ("GOOGLE".equals(c.channel()) && "play_store".equals(store));
                            if (!storeOk) return Optional.empty();
                            verifiedBy = "REST";
                            String pd = t.path("purchase_date").asText(null);
                            if (pd != null) purchasedAt = Instant.parse(pd);
                        }
                    }
                } else log.warn("RevenueCat 조회 실패 {}", res.statusCode());
            } catch (Exception e) {
                log.warn("RevenueCat 조회 오류: {}", e.toString());
            }
        } else if (trustInDev) {
            verifiedBy = "DEV"; // 개발 전용: 운영에서는 SOTDAM_RC_TRUST_DEV=false + REVENUECAT_SECRET_KEY 필수
        }
        if (verifiedBy == null) return Optional.empty();
        StoreReceipt r = new StoreReceipt();
        r.setChannel(c.channel()); r.setTransactionId(c.storeTransactionId()); r.setUserId(userId); r.setProductId(c.productId().toLowerCase());
        r.setAmount(tier); r.setPurchasedAt(purchasedAt); r.setVerifiedBy(verifiedBy);
        return Optional.of(receipts.save(r));
    }
}
