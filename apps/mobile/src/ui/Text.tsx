import { memo } from "react";
import { Platform, StyleSheet, Text as RNText, type TextProps, type TextStyle } from "react-native";
import { getLocale } from "@sotdam/shared";
import { usePrefs } from "@/lib/prefs";
import { fonts, usePalette } from "./theme";

export type Variant = "brand" | "title" | "serif" | "h2" | "body" | "bodyBold" | "caption" | "button" | "cookStep" | "display" | "displaySoft" | "topTitle" | "number" | "eyebrow";

/*
 * 글자 단계(DESIGN §28, 웹과 같다): 큰 제목 25/600 · 섹션 19/600 · 카드 제목 16/600 · 본문 15/500 · 보조 14/500. 굵기는 두 가지뿐.
 */
const base: Record<Variant, TextStyle> = {
  brand: { fontFamily: fonts.semibold, fontSize: 25, lineHeight: 33, letterSpacing: -0.9 },
  title: { fontFamily: fonts.semibold, fontSize: 25, lineHeight: 33, letterSpacing: -0.9 },
  serif: { fontFamily: fonts.semibold, fontSize: 21, lineHeight: 29, letterSpacing: -0.7 },
  h2: { fontFamily: fonts.semibold, fontSize: 19, lineHeight: 27, letterSpacing: -0.6 },
  body: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 23, letterSpacing: -0.3 },
  bodyBold: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.4 },
  caption: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, letterSpacing: -0.3 },
  button: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.4 },
  // 요리 모드 한 단계 문장: 멀리서도 읽히게 크게(25 이상)
  cookStep: { fontFamily: fonts.semibold, fontSize: 25, lineHeight: 36, letterSpacing: -0.9 },
  // 큰 제목·레시피 이름
  display: { fontFamily: fonts.semibold, fontSize: 25, lineHeight: 34, letterSpacing: -0.9 },
  // 큰 제목 위 보조 한 줄
  displaySoft: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, letterSpacing: -0.3 },
  // 작은 머리말
  eyebrow: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, letterSpacing: -0.3 },
  topTitle: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 25, letterSpacing: -0.5 },
  // 숫자 타일(조리 15분 등)
  number: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 26, letterSpacing: -0.5 },
};

/*
 * 언어별 글꼴: 한국어는 Pretendard(한글 · 영문 · 숫자가 한 벌), 다른 언어는 기기 기본 글꼴(Android Roboto · Noto, iOS SF Pro · 히라기노 · 핑팡 …).
 * 일본어 · 중국어 글꼴을 앱에 넣으면 수십 MB 가 늘어난다. 굵기(500 · 600)는 같은 숫자로 바꿔 지킨다.
 */
const SYSTEM_WEIGHT: Record<string, TextStyle["fontWeight"]> = {
  "Pretendard-Medium": "500",
  "Pretendard-SemiBold": "600",
};
function localeFont(style: TextStyle): TextStyle | null {
  if (getLocale() === "ko") return null;
  const w = style.fontFamily ? SYSTEM_WEIGHT[style.fontFamily] : undefined;
  // iOS "System" = SF Pro(+ 언어별 시스템 글꼴), Android "sans-serif" = Roboto(+ Noto CJK · 태국 · 데바나가리)
  return w ? { fontFamily: Platform.select({ ios: "System", android: "sans-serif", default: undefined }), fontWeight: w } : null;
}

type Props = TextProps & { variant?: Variant; color?: string; center?: boolean };

/** 앱 글자: 사용자가 고른 글자 크기 배율 + 시스템 글자 크기(최대 2배)를 함께 따른다. */
export const Text = memo(function Text({ variant = "body", color, center, style, children, ...rest }: Props) {
  const p = usePalette();
  const scale = usePrefs((s) => s.textScale);
  const b = base[variant];
  const flat = StyleSheet.flatten([b, style]) ?? {};
  const swap = localeFont(flat);
  // 화면에서 글자 크기만 키우고 줄 높이를 안 준 곳(큰 이모지 등): 줄 높이가 작으면 안드로이드에서 위아래가 잘린다 → 크기에 맞춰 늘린다
  const own = StyleSheet.flatten(style);
  const minLine = own?.fontSize && !own.lineHeight ? own.fontSize * 1.4 : 0;
  return (
    <RNText
      maxFontSizeMultiplier={2}
      {...rest}
      style={[
        b,
        { color: color ?? p.text, fontSize: (b.fontSize ?? 16) * scale, lineHeight: Math.max((b.lineHeight ?? 24) * scale, minLine) },
        center && { textAlign: "center" },
        style,
        swap,
      ]}
    >
      {children}
    </RNText>
  );
});
