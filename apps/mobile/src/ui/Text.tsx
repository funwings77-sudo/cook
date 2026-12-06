import { memo } from "react";
import { Text as RNText, type TextProps, type TextStyle } from "react-native";
import { usePrefs } from "@/lib/prefs";
import { fonts, usePalette } from "./theme";

export type Variant = "brand" | "title" | "serif" | "h2" | "body" | "bodyBold" | "caption" | "button" | "cookStep" | "display" | "displaySoft" | "topTitle" | "number";

const base: Record<Variant, TextStyle> = {
  brand: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 40 },
  title: { fontFamily: fonts.heavy, fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
  serif: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 36 },
  h2: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 25, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  button: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 24 },
  cookStep: { fontFamily: fonts.heavy, fontSize: 28, lineHeight: 40, letterSpacing: -0.8 },
  // v6.1 큰 제목·레시피 이름: 굵은 고딕(DESIGN.md 12.2 — 시안의 굵은 제목)
  display: { fontFamily: fonts.heavy, fontSize: 28, lineHeight: 34, letterSpacing: -0.7 },
  displaySoft: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 24, letterSpacing: -0.2 },
  topTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 25, letterSpacing: -0.3 },
  // 숫자 타일(조리 15분 등): 숫자 28px 800
  number: { fontFamily: fonts.heavy, fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
};

type Props = TextProps & { variant?: Variant; color?: string; center?: boolean };

/** 앱 글자: 사용자가 고른 글자 크기 배율 + 시스템 글자 크기(최대 2배)를 함께 따른다. */
export const Text = memo(function Text({ variant = "body", color, center, style, ...rest }: Props) {
  const p = usePalette();
  const scale = usePrefs((s) => s.textScale);
  const b = base[variant];
  return (
    <RNText
      maxFontSizeMultiplier={2}
      {...rest}
      style={[
        b,
        { color: color ?? p.text, fontSize: (b.fontSize ?? 16) * scale, lineHeight: (b.lineHeight ?? 24) * scale },
        center && { textAlign: "center" },
        style,
      ]}
    />
  );
});
