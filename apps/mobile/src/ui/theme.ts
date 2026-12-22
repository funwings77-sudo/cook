import { AccessibilityInfo, Platform, type ViewStyle } from "react-native";
import { color, dine, ember, radius, sky, space, size, sdButton, sdColor, sdDimension, sdDuration, sdFontSize, sdLineHeight, sdRadius, sdSpacing } from "@sotdam/shared";

export { color, dine, ember, radius, sky, space, size, sdButton, sdColor, sdDimension, sdDuration, sdFontSize, sdLineHeight, sdRadius, sdSpacing };

/**
 * v6.1 팔레트(DESIGN.md 12장 "따뜻한 갈색 식탁 + 주황"): 항상 어두움.
 * v5 키 이름(bgTop·glass·sage…)은 화면 코드가 그대로 컴파일되도록 남기고, 뜻을 v6.1 면에 맞춰 옮긴다.
 */
export type Palette = {
  /** 단색 앱 바탕(가장자리 #0e0f0e) */
  bg: string;
  /** 위쪽 은은한 빛 → 아래 바탕 */
  bgTop: string;
  bgBottom: string;
  /** (v5 유리 면) → v6 surface: 카드·검색창·칩·원형 버튼 */
  glass: string;
  /** (v5 진한 유리) → v6 surface2: 타일 안 칸·선택 안 된 칩·입력칸 */
  glassStrong: string;
  /** (v5 밝은 테두리) → v6 hairline */
  glassLine: string;
  /** (v5 세이지 주요 행동) → v6 saffron 강조: 주요 행동·선택된 탭·AI 버튼 */
  sage: string;
  onSage: string;
  /** saffron 강조(sage와 같은 값, 새 코드는 이 이름을 쓴다) */
  accent: string;
  onAccent: string;
  /** 주황 옅은 바탕(선택된 제안 칩·시간 배지·'추천' 배지) — orange 테두리와 함께 */
  accentSoft: string;
  /** 별점 */
  star: string;
  /** 샴페인 금빛(머리말 · 고른 탭 · 단계 번호) */
  gold: string;
  /** 고른 칩 바탕(아이보리)과 그 위 글자 */
  ivory: string;
  onIvory: string;
  /** '있어요'·성공 체크(v6 sage 초록) */
  success: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  /** 보조 숫자 단위에만 */
  faint: string;
  line: string;
  divider: string;
  olive: string;
  onOlive: string;
  saffron: string;
  tomato: string;
  /** 선택된 칩·잠금 배지: 밝은 크림 바탕 + 검은 글자(saffron은 화면당 1~2곳만) */
  primaryBg: string;
  primaryText: string;
  tileCream: string;
  tileButter: string;
  tileSage: string;
  tileText: string;
  /** 음식 사진이 불러와지기 전 따뜻한 갈색 */
  photo: string;
  dark: boolean;
};

const dark: Palette = {
  bg: ember.bg,
  bgTop: ember.bg,
  bgBottom: ember.bgBottom,
  glass: ember.surface,
  glassStrong: ember.surface2,
  glassLine: ember.line,
  sage: ember.accent,
  onSage: ember.onAccent,
  accent: ember.accent,
  onAccent: ember.onAccent,
  accentSoft: ember.accentSoft,
  star: ember.star,
  gold: ember.gold,
  ivory: ember.ivory,
  onIvory: ember.onIvory,
  success: ember.sage,
  surface: ember.surface,
  surface2: ember.surface2,
  text: ember.text,
  muted: ember.muted,
  faint: ember.faint,
  line: ember.line,
  divider: ember.line,
  // 선택된 재료 칩 등 '켜짐' 면: 짙은 호박 갈색 + 크림 글자
  olive: "#4d3a0a",
  onOlive: ember.text,
  saffron: ember.accent,
  tomato: ember.tomato,
  // 선택된 칩·잠금 배지: v9는 호박 노랑 채움 + 짙은 갈색 글자
  primaryBg: ember.accent,
  primaryText: ember.onAccent,
  // 분류 자리표시 타일: 어두운 따뜻한 톤(빈 회색 칸 금지)
  tileCream: "#2f291f",
  tileButter: "#33291a",
  tileSage: "#262619",
  tileText: ember.text,
  photo: ember.photoPlaceholder,
  dark: true,
};

/** 요리 모드는 항상 기존 요리 모드 색. */
export const cookPalette: Palette = {
  ...dark,
  bg: color.cookBg,
  bgTop: color.cookBg,
  bgBottom: color.cookBg,
  surface: color.cookCard,
  surface2: "#2f291f",
  glass: color.cookCard,
  glassStrong: "#2f291f",
  glassLine: color.cookLine,
  line: color.cookLine,
  divider: color.cookLine,
  text: color.cookText,
  muted: color.cookMuted,
  primaryBg: color.cookText,
  primaryText: color.ink,
};

/** 시스템 밝은/어두운 설정과 상관없이 v6.1은 언제나 어두운 팔레트. */
export function usePalette(): Palette {
  return dark;
}

/** 앱 바탕: 먹색 위 #18130a → 아래 #140f07(못 그리면 단색). 이름은 v5 그대로. */
export function skyBg(p: Palette): ViewStyle {
  return { backgroundColor: p.bg, backgroundImage: `linear-gradient(180deg, ${p.bgTop} 0%, ${p.bgBottom} 100%)` };
}

/** v6.1 면: surface + 얇은 hairline(유리·흐림 없음). strong이면 surface2. */
export function glass(p: Palette, strong?: boolean): ViewStyle {
  return { backgroundColor: strong ? p.glassStrong : p.glass, borderColor: p.glassLine, borderWidth: 1 };
}

/** 사진 위 반투명 검정 원(뒤로·공유·저장, 시간 알약). */
export const scrimCircle = "rgba(18,14,6,0.7)";

/** 사진 아래쪽 어두운 그라데이션(글자를 올리는 자리). */
export function heroFade(strength: "soft" | "strong" = "strong"): ViewStyle {
  return {
    backgroundImage:
      strength === "strong"
        ? "linear-gradient(180deg, rgba(24,19,10,0) 0%, rgba(24,19,10,0.55) 45%, rgba(24,19,10,0.92) 80%, #18130a 100%)"
        : "linear-gradient(180deg, rgba(18,14,6,0) 0%, rgba(18,14,6,0.6) 60%, rgba(18,14,6,0.92) 100%)",
  };
}

/** 모서리(v9, DESIGN §18): 큰 카드 24 · 목록 카드 20 · 알약 999 · 원형 버튼 44(+여백으로 48) */
export const r5 = { card: 24, small: 20, pill: 999, circle: 44 } as const;

/**
 * 글꼴 패밀리(DESIGN §19): 한국어는 웹과 같은 Noto Sans KR. Android는 굵기별 파일 이름으로 지정해야 한다.
 * 굵기는 400 · 500 · 600 · 700 네 단계만 — 예전 이름 heavy · serif 는 700(Bold)로 그린다.
 */
export const fonts = {
  regular: "NotoSansKR_400Regular",
  medium: "NotoSansKR_500Medium",
  semibold: "NotoSansKR_600SemiBold",
  bold: "NotoSansKR_700Bold",
  heavy: "NotoSansKR_700Bold",
  serif: "NotoSansKR_700Bold",
} as const;

/** 카드 그림자: 어두운 바탕에서는 아주 옅게만(테두리가 면을 나눈다). */
export const softShadow: ViewStyle = { boxShadow: "0 10px 28px rgba(0,0,0,0.35)" };

/** 진한 그림자: 떠 있는 탭 막대·모달·떠 있는 행동 버튼에만. */
export const floatingShadow: ViewStyle =
  Platform.OS === "ios"
    ? { shadowColor: "#000", shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 12 } }
    : { elevation: 14 };

/*
 * 누름 반응(DESIGN §13.3): 눌린 동안 살짝 줄어들고 아주 조금 흐려진다 — 웹 .sd-press 와 같은 비율.
 * sm = 칩·작은 버튼 0.95, md = 카드·큰 버튼 0.97, icon = 원형 아이콘 0.9.
 * 기기 설정 '동작 줄이기'가 켜져 있으면 줄어들지 않고 흐려지기만 한다.
 */
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduceMotion = !!v; }).catch(() => {});
AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v: boolean) => { reduceMotion = !!v; });

const pressScale = { sm: 0.95, md: 0.97, icon: 0.9, card: 0.98 } as const;
export type PressKind = keyof typeof pressScale;
export function press(pressed: boolean, kind: PressKind = "md", dim = 0.88): ViewStyle {
  if (!pressed) return {};
  return reduceMotion ? { opacity: dim } : { opacity: Math.max(dim, 0.9), transform: [{ scale: pressScale[kind] }] };
}
