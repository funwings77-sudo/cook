package com.sotdam.api.brew;

import com.sotdam.api.ferment.BatchStats;
import com.sotdam.api.ferment.FermentBatch;
import java.util.List;
import java.util.Set;

/** 발효 배치와 관련된 v4 공통 규칙: 술 종류 판정·처음/마지막 비중·스타일 범위 비교 */
public final class BrewBatches {
    private BrewBatches() {}

    /** 알코올이 생기는 배치 종류(성인 인증 필요). 콤부차는 1% 미만이라 제외. */
    public static final Set<String> ALCOHOLIC_KINDS = Set.of("MAKGEOLLI", "YAKJU", "WINE", "MEAD", "CIDER", "BEER");

    public static boolean alcoholicKind(String kind) { return kind != null && ALCOHOLIC_KINDS.contains(kind); }

    public static Double firstGravity(FermentBatch b) {
        if (b.getOg() != null) return b.getOg();
        for (FermentBatch.Log l : b.logs()) if (l.gravity() != null) return l.gravity();
        return null;
    }

    public static Double lastGravity(FermentBatch b) {
        List<FermentBatch.Log> logs = b.logs();
        for (int i = logs.size() - 1; i >= 0; i--) if (logs.get(i).gravity() != null) return logs.get(i).gravity();
        return null;
    }

    /**
     * 스타일 범위 비교: OG는 언제나, FG·도수는 발효가 끝났을 때(DONE 또는 비중이 멈춤 STABLE)만 — 한창 발효 중인 비중은 최종값이 아니라서.
     * 스타일이 없거나 비교할 값이 없으면 null.
     */
    public static FermentStyles.Check styleCheck(FermentBatch b, BatchStats.Stats stats) {
        if (b.getStyle() == null) return null;
        var style = FermentStyles.find(b.getStyle()).orElse(null);
        if (style == null) return null;
        Double og = firstGravity(b);
        boolean finished = "DONE".equals(b.getStatus()) || (stats != null && "STABLE".equals(stats.trend()));
        Double last = lastGravity(b);
        boolean hasFinal = finished && last != null && (b.getOg() != null || b.logs().stream().filter(l -> l.gravity() != null).count() > 1);
        Double fg = hasFinal ? last : null;
        Double abv = hasFinal && og != null ? (og >= last ? BatchStats.abv(og, last) : 0.0) : null;
        return FermentStyles.check(style, og, fg, abv);
    }
}
