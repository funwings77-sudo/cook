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
 * 공개 레시피의 가벼운 색인(메모리). 레시피 2만여 개를 고를 때마다 재료·단계 JSON 까지 통째로 읽지 않게,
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
                      String textLanguage,
                      // 찾기 거르기 · 정렬
                      int totalMinutes, String allergens, String diets, Integer costPerServingKrw, String course, String sourceKind,
                      String cookingMethod, Integer kcalPerServing, boolean stepPhotos, Long sponsorBriefId) {
        public boolean untranslated() { return textLanguage != null; }
        public double rating() { return ratingCount == 0 ? 0 : Math.round(ratingSum * 10.0 / ratingCount) / 10.0; }
        public List<String> themeList() {
            return themes == null ? List.of() : Arrays.stream(themes.split("[|]")).filter(x -> !x.isBlank()).toList();
        }
    }

    private static final AtomicLong VERSION = new AtomicLong();
    private static final long MAX_AGE_MS = 5 * 60_000; // 놓친 변경(직접 SQL 등)이 있어도 5분 뒤 뒤에서 다시 읽어 맞춘다
    private static final int MAX_PATCH = 200;          // 이만큼까지는 바뀐 레시피만 다시 읽는다
    /** 몇 번째 변경이 어느 레시피였나(없으면 일괄 수정 → 전부 다시 읽기) */
    private static final Map<Long, Long> CHANGES = new java.util.concurrent.ConcurrentHashMap<>();

    private record Snapshot(long version, long loadedAt, List<Row> rows) {}

    private final EntityManager em;
    private final TransactionTemplate tx;
    private volatile Snapshot snap;
    private final java.util.concurrent.atomic.AtomicBoolean refreshing = new java.util.concurrent.atomic.AtomicBoolean();

    public RecipeIndex(EntityManager em, org.springframework.transaction.PlatformTransactionManager tm) {
        this.em = em;
        this.tx = new TransactionTemplate(tm);
        this.tx.setReadOnly(true);
    }

    /** 레시피가 바뀌었다고 알린다(커밋 뒤에 한 번 더 — 커밋 전 옛 값을 읽어 둔 색인이 남지 않게) */
    public static void invalidate() { changed(null); }

    /** 레시피 하나가 바뀌었다(id 가 null 이면 일괄 수정) */
    private static void changed(Long id) {
        mark(id);
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCompletion(int status) { mark(id); }
            });
        }
    }

    private static void mark(Long id) {
        long v = VERSION.incrementAndGet();
        if (id != null) CHANGES.put(v, id);
        CHANGES.remove(v - 2 * MAX_PATCH);
    }

    /** from 뒤에 바뀐 레시피들. 너무 많거나 일괄 수정이 섞였으면 null */
    private static java.util.Set<Long> changedSince(long from, long to) {
        if (to - from > MAX_PATCH) return null;
        java.util.Set<Long> ids = new java.util.HashSet<>();
        for (long v = from + 1; v <= to; v++) {
            Long id = CHANGES.get(v);
            if (id == null) return null;
            ids.add(id);
        }
        return ids;
    }

    /** 공개(PUBLISHED) 레시피 전부, 최신 공개 순이 아니라 id 순 */
    public List<Row> published() {
        Snapshot s = snap;
        long v = VERSION.get();
        if (s != null && s.version() == v) {
            if (System.currentTimeMillis() - s.loadedAt() >= MAX_AGE_MS) refreshLater();
            return s.rows();
        }
        synchronized (this) {
            s = snap;
            v = VERSION.get();
            if (s != null && s.version() == v) return s.rows();
            final long readAt = v;
            final Snapshot old = s;
            java.util.Set<Long> ids = old == null ? null : changedSince(old.version(), v);
            List<Row> rows = tx.execute(st -> ids == null ? read(null) : patch(old.rows(), ids));
            snap = new Snapshot(readAt, ids == null ? System.currentTimeMillis() : old.loadedAt(), rows);
            return rows;
        }
    }

    /** 오래된 색인은 기다리게 하지 않고 뒤에서 다시 읽는다 */
    private void refreshLater() {
        if (!refreshing.compareAndSet(false, true)) return;
        Thread.ofVirtual().name("recipe-index").start(() -> {
            try {
                long v = VERSION.get();
                List<Row> rows = tx.execute(st -> read(null));
                synchronized (this) {
                    if (snap == null || snap.version() <= v) snap = new Snapshot(v, System.currentTimeMillis(), rows);
                }
            } catch (RuntimeException e) {
                org.slf4j.LoggerFactory.getLogger(RecipeIndex.class).warn("레시피 색인 다시 읽기 실패: {}", e.toString());
            } finally {
                refreshing.set(false);
            }
        });
    }

    /** 바뀐 레시피만 다시 읽어 끼운다(id 순 유지) */
    private List<Row> patch(List<Row> old, java.util.Set<Long> ids) {
        List<Row> out = new ArrayList<>(old.size() + ids.size());
        for (Row r : old) if (!ids.contains(r.id())) out.add(r);
        out.addAll(read(ids));
        out.sort(java.util.Comparator.comparingLong(Row::id));
        return List.copyOf(out);
    }

    private List<Row> read(java.util.Set<Long> ids) {
        var query = em.createQuery(
                "select r.id, r.title, r.titleChosung, r.country, r.region, r.category, r.difficulty, r.adultOnly, r.hasCover, "
                        + "r.ratingSum, r.ratingCount, r.ingredientNames, r.ingredientSlugs, r.themes, r.sourceOriginalId, r.publishedAt, r.verified, r.cookCount, r.textLanguage, "
                        + "r.totalMinutes, r.allergens, r.diets, r.costPerServingKrw, r.course, r.sourceKind, r.cookingMethod, r.kcalPerServing, r.stepPhotos, r.sponsorBriefId "
                        + "from Recipe r where r.status = 'PUBLISHED' " + (ids == null ? "" : "and r.id in :ids ") + "order by r.id", Object[].class);
        if (ids != null) query.setParameter("ids", ids);
        List<Object[]> raw = query.getResultList();
        List<Row> out = new ArrayList<>(raw.size());
        for (Object[] o : raw) {
            out.add(new Row(((Number) o[0]).longValue(), (String) o[1], nz((String) o[2]), nz((String) o[3]), (String) o[4], nz((String) o[5]),
                    nz((String) o[6]), Boolean.TRUE.equals(o[7]), o[8] == null ? 0 : ((Number) o[8]).intValue(),
                    o[9] == null ? 0 : ((Number) o[9]).longValue(), o[10] == null ? 0 : ((Number) o[10]).intValue(),
                    nz((String) o[11]), nz((String) o[12]), nz((String) o[13]), (String) o[14], (Instant) o[15],
                    Boolean.TRUE.equals(o[16]), o[17] == null ? 0 : ((Number) o[17]).intValue(), same((String) o[18]),
                    o[19] == null ? 0 : ((Number) o[19]).intValue(), same(nz((String) o[20])), same(nz((String) o[21])), (Integer) o[22], same((String) o[23]),
                    same((String) o[24]), same((String) o[25]), (Integer) o[26], Boolean.TRUE.equals(o[27]), (Long) o[28]));
        }
        return List.copyOf(out);
    }

    /** 몇 가지뿐인 값은 한 벌만 둔다(메모리) */
    private static String same(String s) { return s == null ? null : s.intern(); }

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
        void onChange(Object any) { changed(any instanceof Recipe r ? r.getId() : null); }
    }
}
