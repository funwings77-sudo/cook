package com.sotdam.api.partner;

import com.sotdam.api.b2b.B2b;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 데이터 API 키·사용량. FREE 월 1,000회(재료·영양만), PRO 월 100,000회(+ 레시피). 한도는 사업자 계정(키 전체 합) 기준 한 달.
 */
@Service
public class ApiKeyService {
    private static final SecureRandom RND = new SecureRandom();
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    static final int MAX_KEYS = 10;

    public record ApiKeyInfo(long id, String name, String prefix, String createdAt, String lastUsedAt, String key) {}
    public record DayCalls(String date, long calls) {}
    public record ApiUsage(String plan, String planActiveUntil, String month, long calls, long limit, List<DayCalls> byDay, long proMonthlyKrw) {}
    /** 필터가 쓰는 확인 결과 */
    public record Metered(long keyId, long ownerId, String plan, long limit, long used, boolean allowed) {}

    private final ApiKey.Repo keys;
    private final ApiKey.Usages usages;
    private final ApiKey.RecipeServes serves;
    private final B2b.Guard guard;

    public ApiKeyService(ApiKey.Repo keys, ApiKey.Usages usages, ApiKey.RecipeServes serves, B2b.Guard guard) {
        this.keys = keys;
        this.usages = usages;
        this.serves = serves;
        this.guard = guard;
    }

    @Transactional(readOnly = true)
    public List<ApiKeyInfo> list(long uid) {
        guard.requireBusiness(uid);
        return keys.findByOwnerIdAndRevokedAtIsNullOrderByIdDesc(uid).stream().map(k -> view(k, null)).toList();
    }

    @Transactional
    public ApiKeyInfo create(long uid, String name) {
        guard.requireBusiness(uid);
        String n = name == null || name.isBlank() ? "기본 키" : name.trim();
        if (n.length() > 80) throw ApiException.invalid("키 이름은 80자까지예요");
        if (keys.countByOwnerIdAndRevokedAtIsNull(uid) >= MAX_KEYS) throw ApiException.conflict("키는 " + MAX_KEYS + "개까지 만들 수 있어요");
        StringBuilder sb = new StringBuilder("sd_live_");
        for (int i = 0; i < 40; i++) sb.append(ALPHABET.charAt(RND.nextInt(ALPHABET.length())));
        String raw = sb.toString();
        ApiKey k = new ApiKey();
        k.setOwnerId(uid); k.setName(n); k.setPrefix(raw.substring(0, 14)); k.setKeyHash(hash(raw));
        keys.save(k);
        return view(k, raw);
    }

    /** 개발 시드 전용: 정해진 키 원문으로 등록(원문은 저장하지 않음) */
    @Transactional
    public void seedKey(long uid, String name, String raw) {
        if (keys.findByKeyHash(hash(raw)).isPresent()) return;
        ApiKey k = new ApiKey();
        k.setOwnerId(uid); k.setName(name); k.setPrefix(raw.substring(0, 14)); k.setKeyHash(hash(raw));
        keys.save(k);
    }

    @Transactional
    public void revoke(long uid, long id) {
        guard.requireBusiness(uid);
        ApiKey k = keys.findById(id).filter(x -> x.getOwnerId() == uid && x.getRevokedAt() == null).orElseThrow(() -> ApiException.notFound("API 키"));
        k.setRevokedAt(Instant.now());
    }

    @Transactional(readOnly = true)
    public ApiUsage usage(long uid, String month) {
        guard.requireBusiness(uid);
        String ym = month == null || month.isBlank() ? Months.currentYm() : Months.parse(month).toString();
        String plan = plan(uid);
        List<DayCalls> days = usages.byDay(uid, ym).stream().map(r -> new DayCalls(r[0].toString(), ((Number) r[1]).longValue())).toList();
        return new ApiUsage(plan, guard.activeUntil(uid, "API").map(Instant::toString).orElse(null), ym, usages.callsFor(uid, ym), limit(plan), days,
                B2b.API_PRO_KRW);
    }

    public String plan(long ownerId) { return guard.activeUntil(ownerId, "API").isPresent() ? "PRO" : "FREE"; }

    static long limit(String plan) { return "PRO".equals(plan) ? B2b.API_PRO_MONTHLY_CALLS : B2b.API_FREE_MONTHLY_CALLS; }

    /** 키 확인 + 이번 달 한도 확인 + 호출 1회 기록(한도를 넘으면 기록하지 않음). 없는 키면 empty */
    @Transactional
    public Optional<Metered> meter(String rawKey) {
        if (rawKey == null || rawKey.isBlank() || rawKey.length() > 100) return Optional.empty();
        ApiKey k = keys.findByKeyHash(hash(rawKey.trim())).filter(x -> x.getRevokedAt() == null).orElse(null);
        if (k == null) return Optional.empty();
        String plan = plan(k.getOwnerId());
        long limit = limit(plan);
        LocalDate today = Months.today();
        String ym = Months.currentYm();
        long used = usages.callsFor(k.getOwnerId(), ym);
        if (used >= limit) return Optional.of(new Metered(k.getId(), k.getOwnerId(), plan, limit, used, false));
        ApiKey.Usage u = usages.findByKeyIdAndUsageDate(k.getId(), today).orElseGet(() -> {
            ApiKey.Usage n = new ApiKey.Usage(); n.setKeyId(k.getId()); n.setOwnerId(k.getOwnerId()); n.setUsageDate(today); n.setYm(ym); return n;
        });
        u.setCalls(u.getCalls() + 1);
        usages.save(u);
        k.setLastUsedAt(Instant.now());
        return Optional.of(new Metered(k.getId(), k.getOwnerId(), plan, limit, used + 1, true));
    }

    /** 레시피 API가 내보낸 레시피 수를 크리에이터별로 센다(DATA_API 배분 근거) */
    @Transactional
    public void countServed(Map<Long, Long> byCreator) {
        String ym = Months.currentYm();
        byCreator.forEach((creator, n) -> {
            ApiKey.RecipeServe s = serves.findByYmAndCreatorId(ym, creator).orElseGet(() -> {
                ApiKey.RecipeServe x = new ApiKey.RecipeServe(); x.setYm(ym); x.setCreatorId(creator); return x;
            });
            s.setRecipes(s.getRecipes() + n);
            serves.save(s);
        });
    }

    @Transactional(readOnly = true)
    public long totalCalls(String ym) { return usages.totalFor(ym); }

    static String hash(String raw) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    private static ApiKeyInfo view(ApiKey k, String raw) {
        return new ApiKeyInfo(k.getId(), k.getName(), k.getPrefix(), k.getCreatedAt().toString(),
                k.getLastUsedAt() == null ? null : k.getLastUsedAt().toString(), raw);
    }
}
