import { memo } from "react";
import { Text as RNText, type TextProps, type TextStyle } from "react-native";
import { usePrefs } from "@/lib/prefs";
import { fonts, usePalette } from "./theme";

export type Variant = "brand" | "title" | "serif" | "h2" | "body" | "bodyBold" | "caption" | "button" | "cookStep" | "display" | "displaySoft" | "topTitle";

const base: Record<Variant, TextStyle> = {
  brand: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 40 },
  title: { fontFamily: fonts.heavy, fontSize: 24, lineHeight: 32, letterSpacing: -0.7 },
  serif: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 36 },
  h2: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27, letterSpacing: -0.4 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  button: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 24 },
  cookStep: { fontFamily: fonts.heavy, fontSize: 28, lineHeight: 40, letterSpacing: -0.8 },
  // v5 두 톤 큰 제목: 첫 줄 보통 굵기(muted), 둘째 줄 아주 굵게(ink), 자간 -0.03em
  display: { fontFamily: fonts.heavy, fontSize: 32, lineHeight: 40, letterSpacing: -1 },
  displaySoft: { fontFamily: fonts.regular, fontSize: 32, lineHeight: 40, letterSpacing: -1 },
  topTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26, letterSpacing: -0.3 },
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
