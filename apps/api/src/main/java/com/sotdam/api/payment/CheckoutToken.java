package com.sotdam.api.payment;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 결제 페이지용 일회성 토큰: "{만료epoch}.{HMAC(orderNo:userId:exp)}". 앱의 인앱 브라우저처럼 로그인 정보가 없는 곳에서 쓴다. */
@Component
public class CheckoutToken {
    private final byte[] key;

    public CheckoutToken(@Value("${sotdam.jwt.secret}") String secret) { this.key = ("checkout:" + secret).getBytes(StandardCharsets.UTF_8); }

    public String issue(String orderNo, long userId, Instant exp) {
        long e = exp.getEpochSecond();
        return e + "." + sig(orderNo + ":" + userId + ":" + e);
    }

    public boolean valid(String token, String orderNo, long userId) {
        if (token == null || !token.contains(".")) return false;
        String[] p = token.split("\\.", 2);
        long e;
        try { e = Long.parseLong(p[0]); } catch (NumberFormatException x) { return false; }
        if (e < Instant.now().getEpochSecond()) return false;
        return MessageDigest.isEqual(sig(orderNo + ":" + userId + ":" + e).getBytes(StandardCharsets.UTF_8), p[1].getBytes(StandardCharsets.UTF_8));
    }

    private String sig(String s) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
