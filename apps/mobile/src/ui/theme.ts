import { Platform, useColorScheme, type ViewStyle } from "react-native";
import { color, radius, sky, space, size } from "@sotdam/shared";

export { color, radius, sky, space, size };

export type Palette = {
  /** 단색 배경(그라데이션을 못 쓰는 곳: 시트·고정 바닥). 하늘빛 중간색. */
  bg: string;
  /** v5 하늘빛 세로 그라데이션 위·아래 */
  bgTop: string;
  bgBottom: string;
  /** 유리 면(카드·검색창·칩·원형 버튼) */
  glass: string;
  /** 진한 유리(카드 아래 정보 판, 입력칸) */
  glassStrong: string;
  /** 유리 면 테두리(밝은 선) */
  glassLine: string;
  /** 세이지 강조: 선택된 탭 알약, 시간 배지, 주요 행동 알약 */
  sage: string;
  onSage: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  /** 유리 면 안의 구분선(밝은 선은 흰 면 위에서 안 보여서 따로 둔다) */
  divider: string;
  olive: string;
  onOlive: string;
  saffron: string;
  tomato: string;
  primaryBg: string;
  primaryText: string;
  tileCream: string;
  tileButter: string;
  tileSage: string;
  tileText: string;
  dark: boolean;
};

const light: Palette = {
  bg: "#d9e1e7",
  bgTop: sky.light.bgTop,
  bgBottom: sky.light.bgBottom,
  glass: sky.light.glass,
  glassStrong: sky.light.glassStrong,
  glassLine: sky.light.glassLine,
  sage: sky.light.sage,
  onSage: sky.light.onSage,
  surface: sky.light.glass,
  surface2: sky.light.glassStrong,
  text: sky.light.ink,
  // 하늘빛 아래쪽(#c9d4dd) 맨바탕에서도 4.5:1을 넘도록 토큰보다 한 단계 진하게
  muted: "#535b60",
  line: sky.light.glassLine,
  divider: "rgba(17,20,19,0.09)",
  olive: color.olive,
  onOlive: "#f4f1e8",
  saffron: color.saffron,
  tomato: color.tomato,
  primaryBg: sky.light.ink,
  primaryText: "#ffffff",
  tileCream: color.tileCream,
  tileButter: color.tileButter,
  tileSage: color.tileSage,
  tileText: color.ink,
  dark: false,
};

const dark: Palette = {
  bg: "#12181b",
  bgTop: sky.dark.bgTop,
  bgBottom: sky.dark.bgBottom,
  glass: sky.dark.glass,
  glassStrong: sky.dark.glassStrong,
  glassLine: sky.dark.glassLine,
  sage: sky.dark.sage,
  onSage: sky.dark.onSage,
  surface: sky.dark.glass,
  surface2: sky.dark.glassStrong,
  text: sky.dark.ink,
  muted: sky.dark.muted,
  line: sky.dark.glassLine,
  divider: "rgba(255,255,255,0.08)",
  olive: "#2a4d3d",
  onOlive: "#f4f1e8",
  saffron: color.saffron,
  tomato: color.tomato,
  primaryBg: sky.dark.ink,
  primaryText: color.ink,
  tileCream: "#2a2823",
  tileButter: "#3a3222",
  tileSage: "#232c25",
  tileText: sky.dark.ink,
  dark: true,
};

/** 요리 모드는 항상 다크(하늘빛이 아닌 기존 요리 모드 색). */
export const cookPalette: Palette = {
  ...dark,
  bg: color.cookBg,
  bgTop: color.cookBg,
  bgBottom: color.cookBg,
  surface: color.cookCard,
  surface2: "#202622",
  glass: color.cookCard,
  glassStrong: "#202622",
  glassLine: color.cookLine,
  line: color.cookLine,
  divider: color.cookLine,
  text: color.cookText,
  muted: color.cookMuted,
  primaryBg: color.cookText,
  primaryText: color.ink,
};

export function usePalette(): Palette {
  return useColorScheme() === "dark" ? dark : light;
}

/** 하늘빛 세로 그라데이션 배경(RN 새 구조의 CSS backgroundImage, 못 그리면 중간 단색). */
export function skyBg(p: Palette): ViewStyle {
  return { backgroundColor: p.bg, backgroundImage: `linear-gradient(180deg, ${p.bgTop} 0%, ${p.bgBottom} 100%)` };
}

/** 유리 면: 반투명 흰 면 + 밝은 테두리(흐림 효과는 성능 때문에 쓰지 않는다). */
export function glass(p: Palette, strong?: boolean): ViewStyle {
  return { backgroundColor: strong ? p.glassStrong : p.glass, borderColor: p.glassLine, borderWidth: 1 };
}

/** v5 모서리: 화면 카드 28 · 작은 카드 22 · 알약 999 · 원형 버튼 48 */
export const r5 = { card: 28, small: 22, pill: 999, circle: 48 } as const;

/** 글꼴 패밀리(Android는 굵기별 파일 이름으로 지정해야 한다). */
export const fonts = {
  regular: "NotoSansKR_400Regular",
  medium: "NotoSansKR_500Medium",
  bold: "NotoSansKR_700Bold",
  heavy: "NotoSansKR_800ExtraBold",
  serif: "NotoSerifKR_700Bold",
} as const;

/** 아주 옅은 그림자(카드). */
export const softShadow: ViewStyle = { boxShadow: "0 8px 24px rgba(30,45,60,0.08)" };

/** 진한 그림자: 떠 있는 탭 막대·모달·떠 있는 행동 버튼에만. */
export const floatingShadow: ViewStyle =
  Platform.OS === "ios"
    ? { shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 15, shadowOffset: { width: 0, height: 12 } }
    : { elevation: 12 };
