import { Platform, useColorScheme, type ViewStyle } from "react-native";
import { color, radius, space, size } from "@sotdam/shared";

export { color, radius, space, size };

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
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
  bg: color.paper,
  surface: color.stone,
  surface2: "#ffffff",
  text: color.ink,
  muted: color.muted,
  line: color.line,
  olive: color.olive,
  onOlive: "#f4f1e8",
  saffron: color.saffron,
  tomato: color.tomato,
  primaryBg: color.ink,
  primaryText: "#ffffff",
  tileCream: color.tileCream,
  tileButter: color.tileButter,
  tileSage: color.tileSage,
  tileText: color.ink,
  dark: false,
};

const dark: Palette = {
  bg: color.cookBg,
  surface: color.cookCard,
  surface2: "#202622",
  text: color.cookText,
  muted: color.cookMuted,
  line: color.cookLine,
  olive: "#2a4d3d",
  onOlive: "#f4f1e8",
  saffron: color.saffron,
  tomato: color.tomato,
  primaryBg: color.cookText,
  primaryText: color.ink,
  tileCream: "#2a2823",
  tileButter: "#3a3222",
  tileSage: "#232c25",
  tileText: color.cookText,
  dark: true,
};

/** 요리 모드는 항상 다크. */
export const cookPalette: Palette = { ...dark, bg: color.cookBg, surface: color.cookCard };

export function usePalette(): Palette {
  return useColorScheme() === "dark" ? dark : light;
}

/** 글꼴 패밀리(Android는 굵기별 파일 이름으로 지정해야 한다). */
export const fonts = {
  regular: "NotoSansKR_400Regular",
  medium: "NotoSansKR_500Medium",
  bold: "NotoSansKR_700Bold",
  heavy: "NotoSansKR_800ExtraBold",
  serif: "NotoSerifKR_700Bold",
} as const;

/** 그림자는 떠 있는 탭 막대·모달에만. */
export const floatingShadow: ViewStyle =
  Platform.OS === "ios"
    ? { shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }
    : { elevation: 10 };
