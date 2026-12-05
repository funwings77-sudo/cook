package com.sotdam.api.recipe;

import com.sotdam.api.common.ApiException;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * 담금주·발효 안전 검사(packages/shared/src/calc.ts 의 safetyCheck 와 같은 규칙).
 * 식약처 안내 독성 원료와 가정 증류(메탄올 중독 위험)를 서버에서 다시 막는다.
 */
public final class SafetyChecker {
    static final List<String> FORBIDDEN = List.of("백선피", "만병초", "초오", "자리공");
    static final List<String> DISTILL = List.of("증류", "소줏고리", "distill", "moonshine", "蒸留", "蒸馏");

    private SafetyChecker() {}

    public static List<String> problems(Recipe r) {
        StringBuilder all = new StringBuilder(r.getTitle()).append(' ').append(r.getSummary() == null ? "" : r.getSummary());
        r.getIngredients().forEach(i -> all.append(' ').append(i.name()).append(' ').append(i.note() == null ? "" : i.note()));
        r.getSteps().forEach(s -> all.append(' ').append(s.text()));
        String text = all.toString().toLowerCase();
        List<String> out = new ArrayList<>();
        for (String w : FORBIDDEN) if (text.contains(w)) out.add("독성 원료 '" + w + "'는 쓸 수 없어요");
        for (String w : DISTILL) if (text.contains(w.toLowerCase())) { out.add("집에서 증류하는 방법은 다루지 않아요(메탄올 중독 위험)"); break; }
        return out;
    }

    public static void enforce(Recipe r) {
        List<String> p = problems(r);
        if (!p.isEmpty()) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "SAFETY_BLOCKED", String.join(" / ", p));
    }
}
