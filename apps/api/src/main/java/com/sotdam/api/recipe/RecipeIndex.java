package com.sotdam.api.recipe;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PostRemove;
import jakarta.persistence.PostUpdate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 공개 레시피의 가벼운 색인(메모리). 레시피 8천여 개를 고를 때마다 재료·단계 JSON 까지 통째로 읽지 않게,
 * 고르기에 필요한 칸만 한 번 읽어 두고 레시피가 바뀌면(저장·삭제·일괄 수정) 다음 요청 때 다시 읽는다.
 * 고른 뒤 화면에 보낼 몇 개만 {@link #load} 로 DB 에서 읽는다.
 */
@Component
public class RecipeIndex {
    /** 고르기용 한 줄(재료·단계 JSON 없음) */
    public record Row(long id, String title, String titleChosung, String country, String region, String category, String difficulty,
                      boolean adultOnly, int hasCover, long ratingSum, int ratingCount, String ingredientNames, String ingredientSlugs,
                      String themes, String sourceOriginalId, Instant publishedAt,
                      // 찾기 자동완성 순위(검수·요리 완료 수)
                      boolean verified, int cookCount,
                      // 번역하지 않은 원문 레시피의 본문 언어(한국어면 null)
                      String textLanguage) {
        public boolean untranslated() { return textLanguage != null; }
        public double rating() { return ratingCount == 0 ? 0 : Math.round(ratingSum * 10.0 / ratingCount) / 10.0; }
        public List<String> themeList() {
            return themes == null ? List.of() : Arrays.stream(themes.split("[|]")).filter(x -> !x.isBlank()).toList();
        }
    }

    private static final AtomicLong VERSION = new AtomicLong();
    private static final long MAX_AGE_MS = 5 * 60_000; // 놓친 변경(직접 SQL 등)이 있어도 5분 안에는 맞춰진다

    private record Snapshot(long version, long loadedAt, List<Row> rows) {}

    private final EntityManager em;
    private final TransactionTemplate tx;
    private volatile Snapshot snap;

    public RecipeIndex(EntityManager em, org.springframework.transaction.PlatformTransactionManager tm) {
        this.em = em;
        this.tx = new TransactionTemplate(tm);
        this.tx.setReadOnly(true);
    }

    /** 레시피가 바뀌었다고 알린다(커밋 뒤에 한 번 더 — 커밋 전 옛 값을 읽어 둔 색인이 남지 않게) */
    public static void invalidate() {
        VERSION.incrementAndGet();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCompletion(int status) { VERSION.incrementAndGet(); }
            });
        }
    }

    /** 공개(PUBLISHED) 레시피 전부, 최신 공개 순이 아니라 id 순 */
    public List<Row> published() {
        Snapshot s = snap;
        long v = VERSION.get();
        if (s != null && s.version() == v && System.currentTimeMillis() - s.loadedAt() < MAX_AGE_MS) return s.rows();
        synchronized (this) {
            s = snap;
            v = VERSION.get();
            if (s != null && s.version() == v && System.currentTimeMillis() - s.loadedAt() < MAX_AGE_MS) return s.rows();
            final long readAt = v;
            List<Row> rows = tx.execute(st -> read());
            snap = new Snapshot(readAt, System.currentTimeMillis(), rows);
            return rows;
        }
    }

    private List<Row> read() {
        List<Object[]> raw = em.createQuery(
                "select r.id, r.title, r.titleChosung, r.country, r.region, r.category, r.difficulty, r.adultOnly, r.hasCover, "
                        + "r.ratingSum, r.ratingCount, r.ingredientNames, r.ingredientSlugs, r.themes, r.sourceOriginalId, r.publishedAt, r.verified, r.cookCount, r.textLanguage "
                        + "from Recipe r where r.status = 'PUBLISHED' order by r.id", Object[].class).getResultList();
        List<Row> out = new ArrayList<>(raw.size());
        for (Object[] o : raw) {
            out.add(new Row(((Number) o[0]).longValue(), (String) o[1], nz((String) o[2]), nz((String) o[3]), (String) o[4], nz((String) o[5]),
                    nz((String) o[6]), Boolean.TRUE.equals(o[7]), o[8] == null ? 0 : ((Number) o[8]).intValue(),
                    o[9] == null ? 0 : ((Number) o[9]).longValue(), o[10] == null ? 0 : ((Number) o[10]).intValue(),
                    nz((String) o[11]), nz((String) o[12]), nz((String) o[13]), (String) o[14], (Instant) o[15],
                    Boolean.TRUE.equals(o[16]), o[17] == null ? 0 : ((Number) o[17]).intValue(), (String) o[18]));
        }
        return List.copyOf(out);
    }

    private static String nz(String s) { return s == null ? "" : s; }

    /** 고른 id 순서 그대로 레시피를 읽는다(그사이 사라진 것은 빠진다). 부르는 쪽 트랜잭션 안에서 쓴다 */
    public List<Recipe> load(RecipeRepository repo, Collection<Long> ids) {
        if (ids.isEmpty()) return List.of();
        Map<Long, Recipe> byId = new HashMap<>();
        for (Recipe r : repo.findAllById(ids)) byId.put(r.getId(), r);
        List<Recipe> out = new ArrayList<>(ids.size());
        for (Long id : ids) { Recipe r = byId.get(id); if (r != null) out.add(r); }
        return out;
    }

    /** Recipe 엔티티가 저장·수정·삭제되면 색인을 낡은 것으로 표시 */
    public static class Listener {
        @PostPersist @PostUpdate @PostRemove
        void changed(Object any) { invalidate(); }
    }
}
