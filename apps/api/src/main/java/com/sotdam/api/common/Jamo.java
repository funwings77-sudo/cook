package com.sotdam.api.common;

/**
 * 한글을 자모로 풀어 쓴다: "닭갈비" → "ㄷㅏㄹㄱㄱㅏㄹㅂㅣ". 겹받침·겹모음도 낱자로 푼다(ㄺ → ㄹㄱ, ㅘ → ㅗㅏ).
 * 입력하는 도중의 글자("김ㅊ", "달" → "닭")도 앞부분이 같으면 맞게 하려고 쓴다(자동완성).
 */
public final class Jamo {
    private static final String[] CHO = {"ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"};
    private static final String[] JUNG = {"ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅗㅏ","ㅗㅐ","ㅗㅣ","ㅛ","ㅜ","ㅜㅓ","ㅜㅔ","ㅜㅣ","ㅠ","ㅡ","ㅡㅣ","ㅣ"};
    private static final String[] JONG = {"","ㄱ","ㄲ","ㄱㅅ","ㄴ","ㄴㅈ","ㄴㅎ","ㄷ","ㄹ","ㄹㄱ","ㄹㅁ","ㄹㅂ","ㄹㅅ","ㄹㅌ","ㄹㅍ","ㄹㅎ","ㅁ","ㅂ","ㅂㅅ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"};
    private Jamo() {}

    public static String of(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder(s.length() * 3);
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            int c = ch - 0xAC00;
            if (c >= 0 && c < 11172) {
                b.append(CHO[c / 588]).append(JUNG[(c % 588) / 28]).append(JONG[c % 28]);
            } else {
                String compat = compound(ch);
                b.append(compat != null ? compat : String.valueOf(ch));
            }
        }
        return b.toString();
    }

    /** 홀로 쓴 겹자모(ㄳ·ㄺ·ㅘ…)도 낱자로 */
    private static String compound(char ch) {
        return switch (ch) {
            case 'ㄳ' -> "ㄱㅅ"; case 'ㄵ' -> "ㄴㅈ"; case 'ㄶ' -> "ㄴㅎ"; case 'ㄺ' -> "ㄹㄱ"; case 'ㄻ' -> "ㄹㅁ"; case 'ㄼ' -> "ㄹㅂ";
            case 'ㄽ' -> "ㄹㅅ"; case 'ㄾ' -> "ㄹㅌ"; case 'ㄿ' -> "ㄹㅍ"; case 'ㅀ' -> "ㄹㅎ"; case 'ㅄ' -> "ㅂㅅ";
            case 'ㅘ' -> "ㅗㅏ"; case 'ㅙ' -> "ㅗㅐ"; case 'ㅚ' -> "ㅗㅣ"; case 'ㅝ' -> "ㅜㅓ"; case 'ㅞ' -> "ㅜㅔ"; case 'ㅟ' -> "ㅜㅣ"; case 'ㅢ' -> "ㅡㅣ";
            default -> null;
        };
    }

    /** 자모(ㄱ~ㅣ)가 하나라도 홀로 들어 있으면 true — 입력하는 중인 글자 */
    public static boolean hasLooseJamo(String s) {
        for (int i = 0; i < s.length(); i++) { char c = s.charAt(i); if (c >= 0x3131 && c <= 0x3163) return true; }
        return false;
    }
}
