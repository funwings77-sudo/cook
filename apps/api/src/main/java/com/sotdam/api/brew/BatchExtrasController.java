package com.sotdam.api.brew;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.ferment.BatchController;
import com.sotdam.api.ferment.FermentBatch;
import com.sotdam.api.security.CurrentUser;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * v4 B3·B6: 스타일 가이드 목록, 배치 스타일 지정, 측정 기기 토큰(배치마다 1개, 해시만 저장)과 기기 측정값 받기.
 * 기기는 POST /api/v1/device/readings 로 { token, gravity?, tempC?, ph? }를 보낸다(로그인 없이 토큰으로, 토큰마다 1분에 1번).
 */
@RestController
@RequestMapping("/api/v1")
public class BatchExtrasController {
    static final String TOKEN_PREFIX = "sdt_";
    static final Duration MIN_INTERVAL = Duration.ofMinutes(1);
    private static final char[] ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".toCharArray();
    private static final SecureRandom RANDOM = new SecureRandom();

    public record StyleBody(String style) {}
    public record DeviceTokenView(long batchId, String token, String endpoint, String createdAt, String lastReadingAt) {}
    public record ReadingBody(String token, Double gravity, Double tempC, Double ph) {}

    private final BatchController.Repo batches;
    private final String endpoint;

    public BatchExtrasController(BatchController.Repo batches, @Value("${sotdam.files-base-url}") String baseUrl) {
        this.batches = batches;
        this.endpoint = baseUrl.replaceAll("/+$", "") + "/api/v1/device/readings";
    }

    // ───────── B3 스타일 ─────────

    @GetMapping("/ferment-styles")
    public List<FermentStyles.Style> styles(@RequestParam(required = false) String kind) {
        return FermentStyles.all().stream().filter(s -> kind == null || kind.isBlank() || kind.equals(s.kind())).toList();
    }

    @PutMapping("/me/batches/{id}/style")
    @Transactional
    public BatchController.BatchView setStyle(@PathVariable long id, @RequestBody(required = false) StyleBody b) {
        FermentBatch fb = own(id);
        String code = b == null || b.style() == null || b.style().isBlank() ? null : b.style().trim();
        if (code != null) {
            FermentStyles.Style s = FermentStyles.find(code).orElseThrow(() -> ApiException.invalid("알 수 없는 스타일이에요: " + code));
            String kind = fb.getKind() == null ? "OTHER" : fb.getKind();
            if (!"OTHER".equals(kind) && !kind.equals(s.kind())) throw ApiException.invalid("이 배치 종류에 맞는 스타일이 아니에요");
        }
        fb.setStyle(code);
        return BatchController.view(fb);
    }

    // ───────── B6 측정 기기 토큰 ─────────

    /** 새 토큰 발급(있으면 바꿈 — 예전 토큰은 바로 못 씀). 토큰 원문은 이 응답에서만 보인다. */
    @PostMapping("/me/batches/{id}/device-token")
    @Transactional
    public DeviceTokenView issue(@PathVariable long id) {
        FermentBatch fb = own(id);
        if (!"ACTIVE".equals(fb.getStatus())) throw ApiException.conflict("끝난 배치에는 기기를 연결할 수 없어요");
        StringBuilder sb = new StringBuilder(TOKEN_PREFIX);
        for (int i = 0; i < 40; i++) sb.append(ALPHABET[RANDOM.nextInt(ALPHABET.length)]);
        String token = sb.toString();
        fb.setDeviceTokenHash(sha256(token));
        fb.setDeviceTokenLast4(token.substring(token.length() - 4));
        fb.setDeviceTokenCreatedAt(Instant.now());
        fb.setDeviceLastReadingAt(null);
        return new DeviceTokenView(fb.getId(), token, endpoint, fb.getDeviceTokenCreatedAt().toString(), null);
    }

    /** 연결된 토큰 — 원문은 저장하지 않으므로 "••••" + 끝 4자만. 없으면 JSON null */
    @GetMapping("/me/batches/{id}/device-token")
    @Transactional(readOnly = true)
    public ResponseEntity<?> current(@PathVariable long id) {
        FermentBatch fb = own(id);
        if (fb.getDeviceTokenHash() == null) return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body("null");
        return ResponseEntity.ok(new DeviceTokenView(fb.getId(), "••••" + fb.getDeviceTokenLast4(), endpoint, fb.getDeviceTokenCreatedAt().toString(),
                fb.getDeviceLastReadingAt() == null ? null : fb.getDeviceLastReadingAt().toString()));
    }

    @DeleteMapping("/me/batches/{id}/device-token")
    @Transactional
    public ResponseEntity<Void> revoke(@PathVariable long id) {
        FermentBatch fb = own(id);
        fb.setDeviceTokenHash(null);
        fb.setDeviceTokenLast4(null);
        fb.setDeviceTokenCreatedAt(null);
        fb.setDeviceLastReadingAt(null);
        return ResponseEntity.noContent().build();
    }

    /** 기기 측정값(공개, 토큰 인증): 비중 0.98~1.2 · 온도 −5~60°C · pH 2~9, 토큰마다 1분에 1번(429 LIMIT_REACHED) */
    @PostMapping("/device/readings")
    @Transactional
    public Map<String, Object> reading(@RequestBody(required = false) ReadingBody b) {
        if (b == null || b.token() == null || !b.token().startsWith(TOKEN_PREFIX) || b.token().length() > 100)
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "기기 토큰이 올바르지 않아요");
        FermentBatch fb = batches.findByDeviceTokenHash(sha256(b.token()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "기기 토큰이 올바르지 않아요"));
        if (b.gravity() == null && b.tempC() == null && b.ph() == null) throw ApiException.invalid("비중·온도·pH 중 하나는 보내 주세요");
        if (b.gravity() != null && (b.gravity().isNaN() || b.gravity() < 0.98 || b.gravity() > 1.2)) throw ApiException.invalid("비중은 0.98~1.2 사이예요");
        if (b.tempC() != null && (b.tempC().isNaN() || b.tempC() < -5 || b.tempC() > 60)) throw ApiException.invalid("온도는 -5~60°C 사이예요");
        if (b.ph() != null && (b.ph().isNaN() || b.ph() < 2 || b.ph() > 9)) throw ApiException.invalid("pH는 2~9 사이예요");
        if (!"ACTIVE".equals(fb.getStatus())) throw ApiException.conflict("끝난 배치예요");
        Instant now = Instant.now();
        if (fb.getDeviceLastReadingAt() != null && fb.getDeviceLastReadingAt().plus(MIN_INTERVAL).isAfter(now))
            throw ApiException.limit("측정값은 1분에 한 번만 보낼 수 있어요");
        var logs = fb.logs();
        logs.add(new FermentBatch.Log(now.toString(), round(b.tempC(), 1), round(b.gravity(), 3), "측정 기기", round(b.ph(), 2), null, "LOG"));
        fb.logs(logs);
        fb.setDeviceLastReadingAt(now);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("accepted", true);
        out.put("batchId", fb.getId());
        out.put("at", now.toString());
        return out;
    }

    private FermentBatch own(long id) {
        FermentBatch fb = batches.findById(id).orElseThrow(() -> ApiException.notFound("발효 기록"));
        if (!fb.getUserId().equals(CurrentUser.id())) throw ApiException.notFound("발효 기록");
        return fb;
    }

    static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Double round(Double v, int digits) {
        if (v == null) return null;
        double f = Math.pow(10, digits);
        return Math.round(v * f) / f;
    }
}
