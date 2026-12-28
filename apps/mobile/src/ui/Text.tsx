import { memo, useMemo, type ReactNode } from "react";
import { Platform, StyleSheet, Text as RNText, type TextProps, type TextStyle } from "react-native";
import { getLocale } from "@sotdam/shared";
import { usePrefs } from "@/lib/prefs";
import { fonts, usePalette } from "./theme";

export type Variant = "brand" | "title" | "serif" | "h2" | "body" | "bodyBold" | "caption" | "button" | "cookStep" | "display" | "displaySoft" | "topTitle" | "number" | "eyebrow";

/*
 * 글자 단계(DESIGN §19, 웹과 같다): 큰 제목 28/700 · 중간 제목 24/700 · 작은 제목 20/600 · 본문 16/400(행간 24) · 보조 15/400 · 캡션 14/500(DESIGN §20.2).
 * 자간은 한글 기준으로 아주 조금만 좁힌다(SF Pro 자간 표는 쓰지 않는다).
 */
const base: Record<Variant, TextStyle> = {
  brand: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  serif: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, letterSpacing: -0.3 },
  h2: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyBold: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24 },
  // 요리 모드 한 단계 문장: 멀리서도 읽히게 크게(25 이상)
  cookStep: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 40, letterSpacing: -0.4 },
  // 큰 제목·레시피 이름
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  // 큰 제목 위 보조 한 줄
  displaySoft: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  // 작은 머리말
  eyebrow: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  topTitle: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.2 },
  // 숫자 타일(조리 15분 등)
  number: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, letterSpacing: -0.3 },
};

/*
 * 언어별 글꼴(DESIGN §19.4): 한국어는 Noto Sans KR, 다른 언어는 기기 기본 글꼴(Android Roboto · Noto, iOS SF Pro · 히라기노 · 핑팡 …).
 * 앱은 공개 사용 통계가 없어 OS 기본 글꼴이 그 언어에서 가장 많이 쓰이는 글꼴이고, 일본어 · 중국어 글꼴을 앱에 넣으면 수십 MB 가 늘어난다.
 * 한국어 글꼴의 굵기 파일 이름을 같은 굵기 숫자로 바꿔 굵기 단계(400~700)는 그대로 지킨다.
 */
const SYSTEM_WEIGHT: Record<string, TextStyle["fontWeight"]> = {
  NotoSansKR_400Regular: "400",
  NotoSansKR_500Medium: "500",
  NotoSansKR_600SemiBold: "600",
  NotoSansKR_700Bold: "700",
};
/*
 * 한국어 화면(DESIGN §19.1): Android 기본 조합처럼 한글은 Noto Sans KR, 영문 · 숫자는 Roboto.
 * React Native 는 글자마다 대체 글꼴을 고르지 못하므로, 문장 안의 영문 · 숫자 덩어리만 같은 굵기의 Roboto 로 감싼다(안쪽 Text).
 */
const ROBOTO: Record<string, string> = {
  NotoSansKR_400Regular: "Roboto_400Regular",
  NotoSansKR_500Medium: "Roboto_500Medium",
  NotoSansKR_600SemiBold: "Roboto_600SemiBold",
  NotoSansKR_700Bold: "Roboto_700Bold",
};
// 영문 · 숫자 덩어리: 글자/숫자로 시작하고 끝나며, 사이의 공백 · 기호(. , : / - + % & ' ’)까지 한 덩어리로
const LATIN_RUN = /[A-Za-z0-9\u00C0-\u024F]+(?:[ .,:/\-+%&'’]+[A-Za-z0-9\u00C0-\u024F]+)*/g;
function withLatinFont(children: ReactNode, family: string | undefined): ReactNode {
  const roboto = family ? ROBOTO[family] : undefined;
  if (!roboto) return children;
  const split = (text: string, key: number | string): ReactNode => {
    if (!/[A-Za-z0-9]/.test(text)) return text;
    const out: ReactNode[] = [];
    let last = 0;
    for (const m of text.matchAll(LATIN_RUN)) {
      const i = m.index ?? 0;
      if (i > last) out.push(text.slice(last, i));
      out.push(<RNText key={`${key}-${i}`} style={{ fontFamily: roboto }}>{m[0]}</RNText>);
      last = i + m[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out.length === 1 ? out[0] : out;
  };
  if (typeof children === "string") return split(children, 0);
  if (typeof children === "number") return split(String(children), 0);
  if (Array.isArray(children)) return children.map((c, i) => (typeof c === "string" || typeof c === "number" ? split(String(c), i) : c));
  return children;
}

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
  // 한국어 화면에서만 영문 · 숫자를 Roboto 로(다른 언어는 기기 기본 글꼴이 이미 그 언어의 글꼴)
  const content = useMemo(() => (swap ? children : withLatinFont(children, flat.fontFamily)), [children, swap, flat.fontFamily]);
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
      {content}
    </RNText>
  );
});
