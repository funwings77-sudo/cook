import { memo } from "react";
import { Platform, StyleSheet, Text as RNText, type TextProps, type TextStyle } from "react-native";
import { getLocale } from "@sotdam/shared";
import { usePrefs } from "@/lib/prefs";
import { fonts, usePalette } from "./theme";

export type Variant = "brand" | "title" | "serif" | "h2" | "body" | "bodyBold" | "caption" | "button" | "cookStep" | "display" | "displaySoft" | "topTitle" | "number" | "eyebrow";

/*
 * 글자 단계(DESIGN §19, 웹과 같다): 큰 제목 28/700 · 중간 제목 24/700 · 작은 제목 20/600 · 본문 16/400(행간 24) · 보조 14/400 · 캡션 12/500.
 * 자간은 한글 기준으로 아주 조금만 좁힌다(SF Pro 자간 표는 쓰지 않는다).
 */
const base: Record<Variant, TextStyle> = {
  brand: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  serif: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, letterSpacing: -0.3 },
  h2: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24 },
  // 요리 모드 한 단계 문장: 멀리서도 읽히게 크게(25 이상)
  cookStep: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 40, letterSpacing: -0.4 },
  // 큰 제목·레시피 이름
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  // 큰 제목 위 보조 한 줄
  displaySoft: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  // 작은 머리말
  eyebrow: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 18 },
  topTitle: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  // 숫자 타일(조리 15분 등)
  number: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, letterSpacing: -0.3 },
};

/*
 * 언어별 글꼴(DESIGN §19.4): 한국어는 Pretendard, 다른 언어는 기기 기본 글꼴(Android Roboto · Noto, iOS SF Pro · 히라기노 · 핑팡 …).
 * 앱은 공개 사용 통계가 없어 OS 기본 글꼴이 그 언어에서 가장 많이 쓰이는 글꼴이고, 일본어 · 중국어 글꼴을 앱에 넣으면 수십 MB 가 늘어난다.
 * Pretendard 굵기 파일 이름을 같은 굵기 숫자로 바꿔 굵기 단계(400~700)는 그대로 지킨다.
 */
const SYSTEM_WEIGHT: Record<string, TextStyle["fontWeight"]> = {
  "Pretendard-Regular": "400",
  "Pretendard-Medium": "500",
  "Pretendard-SemiBold": "600",
  "Pretendard-Bold": "700",
};
function localeFont(style: TextStyle): TextStyle | null {
  if (getLocale() === "ko") return null;
  const w = style.fontFamily ? SYSTEM_WEIGHT[style.fontFamily] : undefined;
  // iOS "System" = SF Pro(+ 언어별 시스템 글꼴), Android "sans-serif" = Roboto(+ Noto CJK · 태국 · 데바나가리)
  return w ? { fontFamily: Platform.select({ ios: "System", android: "sans-serif", default: undefined }), fontWeight: w } : null;
}

type Props = TextProps & { variant?: Variant; color?: string; center?: boolean };

/** 앱 글자: 사용자가 고른 글자 크기 배율 + 시스템 글자 크기(최대 2배)를 함께 따른다. */
export const Text = memo(function Text({ variant = "body", color, center, style, ...rest }: Props) {
  const p = usePalette();
  const scale = usePrefs((s) => s.textScale);
  const b = base[variant];
  const swap = localeFont(StyleSheet.flatten([b, style]) ?? {});
  return (
    <RNText
      maxFontSizeMultiplier={2}
      {...rest}
      style={[
        b,
        { color: color ?? p.text, fontSize: (b.fontSize ?? 16) * scale, lineHeight: (b.lineHeight ?? 24) * scale },
        center && { textAlign: "center" },
        style,
        swap,
      ]}
    />
  );
});
