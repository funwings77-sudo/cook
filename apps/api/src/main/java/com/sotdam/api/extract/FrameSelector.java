package com.sotdam.api.extract;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.TreeSet;

/**
 * 영상 후보 장면(일정 간격으로 뽑은 작은 흑백 그림) 중에서 AI 에게 보낼 장면을 고른다.
 *  1) 첫 장면과 마지막 장면(완성 모습)은 늘 넣는다
 *  2) 앞 장면과 많이 달라진 곳(재료를 넣거나 도구를 바꾼 순간)을 변화가 큰 순서로 — 서로 너무 붙지 않게
 *  3) 남은 자리는 이미 고른 장면에서 가장 먼 곳으로 채워, 오래 끓이는 것처럼 화면이 안 바뀌는 구간도 빠지지 않게
 * 너무 어두운 장면(검은 화면 · 전환 효과)은 변화가 커 보여도 고르지 않는다.
 */
public final class FrameSelector {
    private FrameSelector() {}

    /** 한 장면의 요약: 영상 속 시각(초), 작은 흑백 그림(밝기 0~255), 작은 색 그림(Cb · Cr — 없으면 빈 배열) */
    public record Thumb(double second, int[] luma, int[] chroma) {
        public Thumb(double second, int[] luma) { this(second, luma, new int[0]); }
        double meanLuma() {
            long s = 0;
            for (int v : luma) s += v;
            return luma.length == 0 ? 0 : (double) s / luma.length;
        }
    }

    static final double DARK = 12;

    /** 두 장면의 차이(평균 밝기 차이, 0~255). 크기가 다르면 짧은 쪽 기준 */
    static double diff(int[] a, int[] b) {
        int n = Math.min(a.length, b.length);
        if (n == 0) return 0;
        long s = 0;
        for (int i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
        return (double) s / n;
    }

    /** 두 장면의 차이: 밝기 차이와 색 차이 중 큰 쪽(밝기는 같고 색만 바뀐 장면도 잡는다) */
    static double diff(Thumb a, Thumb b) {
        return Math.max(diff(a.luma(), b.luma()), diff(a.chroma(), b.chroma()));
    }

    /** 고른 장면의 번호(0부터, 시간 순) */
    public static List<Integer> select(List<Thumb> thumbs, int want) {
        int n = thumbs.size();
        if (n == 0 || want <= 0) return List.of();
        if (n <= want) {
            List<Integer> all = new ArrayList<>();
            for (int i = 0; i < n; i++) all.add(i);
            return all;
        }
        double duration = Math.max(1, thumbs.get(n - 1).second() - thumbs.get(0).second());
        double minGap = duration / (want * 2.5);
        TreeSet<Integer> chosen = new TreeSet<>();
        chosen.add(firstBright(thumbs));
        chosen.add(n - 1);

        // 2) 변화가 큰 곳 — 자리의 2/3 까지
        record Change(int idx, double score) {}
        List<Change> changes = new ArrayList<>();
        for (int i = 1; i < n; i++) {
            if (thumbs.get(i).meanLuma() < DARK) continue;
            changes.add(new Change(i, diff(thumbs.get(i - 1), thumbs.get(i))));
        }
        changes.sort(Comparator.comparingDouble(Change::score).reversed());
        int sceneQuota = Math.max(2, want * 2 / 3);
        for (Change c : changes) {
            if (chosen.size() >= sceneQuota) break;
            if (c.score() < 4) break; // 거의 같은 장면
            if (farEnough(thumbs, chosen, c.idx(), minGap)) chosen.add(c.idx());
        }

        // 3) 남은 자리: 고른 장면에서 시간상 가장 먼 장면
        while (chosen.size() < want) {
            int best = -1;
            double bestGap = -1;
            for (int i = 0; i < n; i++) {
                if (chosen.contains(i) || thumbs.get(i).meanLuma() < DARK) continue;
                double gap = nearestGap(thumbs, chosen, i);
                if (gap > bestGap) { bestGap = gap; best = i; }
            }
            if (best < 0) break;
            chosen.add(best);
        }
        return new ArrayList<>(chosen);
    }

    private static int firstBright(List<Thumb> thumbs) {
        for (int i = 0; i < thumbs.size(); i++) if (thumbs.get(i).meanLuma() >= DARK) return i;
        return 0;
    }

    private static boolean farEnough(List<Thumb> thumbs, TreeSet<Integer> chosen, int idx, double minGap) {
        return nearestGap(thumbs, chosen, idx) >= minGap;
    }

    private static double nearestGap(List<Thumb> thumbs, TreeSet<Integer> chosen, int idx) {
        double t = thumbs.get(idx).second();
        Integer lo = chosen.floor(idx), hi = chosen.ceiling(idx);
        double g = Double.MAX_VALUE;
        if (lo != null) g = Math.min(g, Math.abs(t - thumbs.get(lo).second()));
        if (hi != null) g = Math.min(g, Math.abs(thumbs.get(hi).second() - t));
        return g;
    }

    /** 후보를 몇 초 간격으로 뽑을지: 영상 길이에 맞춰 최대 maxCandidates 장, 초당 2장보다 촘촘하지 않게 */
    public static double candidateFps(double durationSeconds, int maxCandidates) {
        if (durationSeconds <= 0) return 1;
        return Math.min(2.0, maxCandidates / durationSeconds);
    }

    /** 0:00 꼴 */
    public static String clock(double seconds) {
        int s = (int) Math.max(0, Math.round(seconds));
        return s >= 3600 ? String.format("%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String.format("%d:%02d", s / 60, s % 60);
    }
}
