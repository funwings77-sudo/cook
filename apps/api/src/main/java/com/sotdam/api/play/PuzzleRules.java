package com.sotdam.api.play;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/** 오늘의 한 솥 규칙(점수 · 열린 재료 수 · 요일 난이도 · 연속 기록). 화면 쪽 같은 계산은 packages/shared/src/play.ts */
public final class PuzzleRules {
    private PuzzleRules() {}

    public static final int CLUES = 6, OPTIONS = 6, MAX_WRONG = 3, HINT_COST = 15, WRONG_COST = 20, MIN_SCORE = 10, EASY_OPTIONS = 4;

    /** 처음 1개 + 더 본 수 + 틀린 수(틀리면 다음 재료가 저절로 열린다) */
    public static int shown(int hints, int wrong) { return shown(hints, wrong, false); }
    public static int shown(int hints, int wrong, boolean easy) { return Math.min(CLUES, start(easy) + hints + wrong); }
    /** 처음 보여 주는 재료 수: 쉬운 버전은 2개 */
    public static int start(boolean easy) { return easy ? 2 : 1; }

    /** 지금 맞히면 받는 점수: 더 볼 때마다 −15, 틀릴 때마다 −20, 맞히면 적어도 10 */
    public static int score(int hints, int wrong) { return Math.max(MIN_SCORE, 100 - HINT_COST * hints - WRONG_COST * wrong); }

    /** 요일 난이도(1 쉬움 ~ 5 낯섦): 월요일은 쉽게, 금요일은 낯선 나라 요리 */
    public static int targetDifficulty(DayOfWeek d) {
        return switch (d) { case MONDAY -> 1; case TUESDAY -> 2; case WEDNESDAY -> 3; case THURSDAY -> 4; case FRIDAY -> 5; case SATURDAY -> 3; case SUNDAY -> 2; };
    }

    /** shieldUsed = 이번 달 하루 지켜 주기를 썼는지 */
    public record Streak(int current, int best, int played, boolean shieldUsed) {}

    /** 끝까지 푼 날들로 연속 기록. 빠진 하루는 그 달에 한 번 지켜 준다(이틀 연달아 빠지면 끊긴다). 오늘은 아직 안 풀었어도 끊기지 않는다 */
    public static Streak streak(List<LocalDate> finished, LocalDate today) {
        List<LocalDate> days = new ArrayList<>(new TreeSet<>(finished));
        int run = 0, best = 0;
        Set<YearMonth> used = new HashSet<>();
        LocalDate prev = null;
        for (LocalDate d : days) {
            if (prev == null || d.equals(prev.plusDays(1))) run++;
            else if (d.equals(prev.plusDays(2)) && used.add(YearMonth.from(prev.plusDays(1)))) run++;
            else run = 1;
            best = Math.max(best, run);
            prev = d;
        }
        if (prev == null) return new Streak(0, 0, 0, false);
        if (prev.isBefore(today.minusDays(1)) && !(prev.equals(today.minusDays(2)) && used.add(YearMonth.from(prev.plusDays(1))))) run = 0;
        return new Streak(run, best, days.size(), used.contains(YearMonth.from(today)));
    }
}
