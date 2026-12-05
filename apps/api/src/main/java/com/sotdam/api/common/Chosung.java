package com.sotdam.api.common;

/** 한글 초성 추출: "김치볶음밥" → "ㄱㅊㅂㅇㅂ" (초성 검색용 색인). */
public final class Chosung {
    private static final char[] CHO = {'ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'};
    private Chosung() {}

    public static String of(String s) {
        StringBuilder b = new StringBuilder();
        for (char ch : s.replace(" ", "").toCharArray()) {
            int c = ch - 0xAC00;
            b.append(c >= 0 && c < 11172 ? CHO[c / 588] : ch);
        }
        return b.toString();
    }

    public static boolean isChosungQuery(String q) {
        return !q.isBlank() && q.replace(" ", "").chars().allMatch(c -> c >= 'ㄱ' && c <= 'ㅎ');
    }
}
