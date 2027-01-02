import { getLocale, intlLocale, localized, localizedCountryNames } from "./i18n";
/**
 * 디자인 토큰 — 「세계 레시피 앱 UI/UX 설계」 기준 + 2026 트렌드 보정.
 * 색은 뜻이 정해져 있다: 같은 뜻에는 같은 색만.
 */
export const color = {
  olive: "#1f3a2e", // 브랜드 면, 이어 하기 카드, 가진 재료 체크
  oliveDeep: "#14261e",
  ink: "#1b1a18", // 본문, 주요 행동 버튼, 탭 막대
  saffron: "#f7be2b", // 지금 눌러야 할 한 곳 (화면당 1곳)
  stone: "#f7f6f4", // 카드·입력 바탕, 벤토 타일
  paper: "#ffffff", // 앱 배경
  tomato: "#e4572e", // 안전 안내 전용 — 다른 용도 금지
  muted: "#6e6b65",
  line: "#eceae6",
  tileCream: "#f7f6f4",
  tileButter: "#fff5d9",
  tileSage: "#f7f6f4",
  // 요리 모드(v10: 흰 바탕)
  cookBg: "#ffffff",
  cookCard: "#f7f6f4",
  cookLine: "#eceae6",
  cookText: "#1b1a18",
  cookMuted: "#6e6b65",
  cookWarn: "#a8321a",
  ok: "#2c7a4b",
} as const;

export const radius = { device: 36, sheet: 28, button: 28, card: 20, chip: 14, small: 14 } as const;

/** 화면 스타일(DESIGN.md 28장 "깔끔한 시안"): 흰 바탕 + 옅은 회색 면 + 노랑 한 가지. 이름은 화면 코드가 그대로 쓰도록 예전 것을 남긴다. */
export const ember = {
  bg: "#ffffff", bgBottom: "#ffffff", surface: "#f7f6f4", surface2: "#f7f6f4", line: "#eceae6",
  text: "#1b1a18", muted: "#6e6b65", faint: "#6e6b65",
  accent: "#f7be2b", onAccent: "#1b1a18", accentSoft: "#fff5d9", star: "#e59a00", heart: "#e5482d",
  gold: "#80590a", ivory: "#1b1a18", onIvory: "#ffffff",
  sage: "#80590a", tomato: "#c8371a", backdrop: "#ffffff",
  switchOff: "#d6d3cc", check: "#b9b5ac", icon: "#151412", iconFaint: "#a19d94",
  photoPlaceholder: "#f7f6f4",
  appWidth: 440,
} as const;

/** 사진 위에 올리는 것(반투명 먹색 알약·원)의 색 — 바탕이 흰색이어도 사진 위에서는 늘 밝은 글자 */
export const onPhoto = { bg: "rgba(20,18,16,0.38)", text: "#ffffff", gold: "#ffffff", line: "rgba(255,255,255,0.5)" } as const;

/** v6 화면 스타일(DESIGN.md 11장): 어두운 식탁 + 사프란 강조. 10장(sky)을 대신한다. */
export const dine = {
  bg: "#0e0f0e", bgGlow: "#161816", surface: "#1c1e1c", surface2: "#262926", line: "rgba(255,255,255,0.08)",
  text: "#f4f3ef", muted: "#a3a8a3", faint: "#7c827c",
  accent: "#f5b82e", onAccent: "#141414", sage: "#8fb07c", tomato: "#ff6b4a", backdrop: "#050505",
  photoFilter: "saturate(1.12) contrast(1.06) brightness(1.02)",
  photoPlaceholder: "#2a2018",
  heroFade: "linear-gradient(180deg, rgba(14,15,14,0) 40%, rgba(14,15,14,0.85) 78%, #0e0f0e 100%)",
  appWidth: 440,
} as const;

/** v5 화면 스타일(DESIGN.md 10장): 하늘빛 배경 + 유리 면 + 세이지 강조. */
export const sky = {
  light: {
    bgTop: "#e8edf1", bgBottom: "#c9d4dd", backdrop: "#9aa0a6",
    glass: "rgba(255,255,255,0.72)", glassStrong: "rgba(255,255,255,0.92)", glassLine: "rgba(255,255,255,0.7)",
    ink: "#111413", muted: "#5b6368", sage: "#5f7552", onSage: "#ffffff",
  },
  dark: {
    bgTop: "#0f1416", bgBottom: "#151c20", backdrop: "#050607",
    glass: "rgba(255,255,255,0.06)", glassStrong: "#1e2529", glassLine: "rgba(255,255,255,0.08)",
    ink: "#f2f2ee", muted: "#9aa3a8", sage: "#7d956e", onSage: "#0f1416",
  },
  appWidth: 440,
  shadow: "0 8px 24px rgba(30,45,60,0.08)",
  tabShadow: "0 12px 30px rgba(0,0,0,0.25)",
} as const;
export const space = { screenX: 20, block: 12, blockLg: 16, unit: 4 } as const;
export const size = { touchMin: 48, buttonH: 56, buttonHLg: 64, cookTextMin: 25, body: 16, captionMin: 12 } as const;

export const font = {
  serif: '"Noto Serif KR", serif', // 브랜드·레시피 이름처럼 '읽는 순간'에만
  sans: '"Noto Sans KR", system-ui, sans-serif', // 버튼·숫자·조리 문장
} as const;

export const type = {
  brand: { family: "serif", weight: 700, size: [28, 36] },
  cookStep: { family: "sans", weight: 800, size: [26, 28], letterSpacing: -0.03 },
  screenTitle: { family: "sans", weight: 800, size: [22, 25], letterSpacing: -0.03 },
  body: { family: "sans", weight: 400, size: 16 },
} as const;

export const motion = { sheetMs: 280, celebrateMs: 900, easing: "cubic-bezier(.2,.8,.2,1)" } as const;

/*
 * ───────── 토큰 3층 (DESIGN.md 13장) ─────────
 * 1층 단계(scale): 숫자 계단만. 화면 코드는 되도록 2층을 쓴다.
 * 2층 의미(semantic): 바탕(bg)·글자(fg)·선(stroke) × 역할(neutral·brand·positive·warning·informative·safety) × 상태(pressed·disabled).
 * 3층 부품(component): 버튼 크기·칩 높이처럼 부품마다 정한 값(sdButton 등).
 * 계단·이름 짓는 방식·움직임 곡선은 SEED Design(Apache-2.0, © 당근마켓)의 Rootage 토큰 구조를 참고했다 — docs/THIRD_PARTY_NOTICES.md.
 * 색 값은 솥담 것(ember)이고, 당근의 브랜드 색·글꼴·로고는 쓰지 않는다.
 */

/** 1층: 간격 계단(4px 기반, 0.5 = 2px). 이름의 숫자 × 4 = px */
export const sdDimension = {
  x0_5: 2, x1: 4, x1_5: 6, x2: 8, x2_5: 10, x3: 12, x3_5: 14, x4: 16, x4_5: 18, x5: 20, x6: 24, x7: 28, x8: 32,
  x9: 36, x10: 40, x12: 48, x13: 52, x14: 56, x16: 64,
} as const;

/** 간격의 '뜻' — 화면 좌우 여백 등은 계단 숫자 대신 이 이름으로 */
export const sdSpacing = {
  gutter: 20, // 화면 좌우
  betweenChips: sdDimension.x2,
  componentY: sdDimension.x3, // 따로 정하지 않은 부품 사이 세로 간격
  sectionY: 22, // 섹션 사이
  navToTitle: sdDimension.x5,
  betweenText: sdDimension.x1_5,
  screenBottom: 104, // 아래 탭 막대만큼
} as const;

/** 1층: 모서리 계단 */
export const sdRadius = { r1: 4, r1_5: 6, r2: 8, r3: 12, r3_5: 14, r4: 16, r4_5: 18, r5: 20, r5_5: 22, r7: 28, r9: 36, full: 9999 } as const;

/** 1층: 시간 계단(ms) */
export const sdDuration = { d1: 50, d2: 100, d3: 150, d4: 200, d5: 250, d6: 300, colorTransition: 150, pressedScale: 150, sheet: 280 } as const;

/** 1층: 움직임 곡선(cubic-bezier 네 수) */
export const sdEasing = {
  linear: [0, 0, 1, 1],
  easing: [0.35, 0, 0.35, 1], // 색·상태 바뀜
  enter: [0, 0, 0.15, 1], // 들어오기(시트·토스트)
  exit: [0.35, 0, 1, 1], // 나가기
  enterExpressive: [0.03, 0.4, 0.1, 1], // 축하처럼 눈에 띄게
  exitExpressive: [0.35, 0, 0.95, 0.55],
  pressedScale: [0, 0, 0.15, 1], // 눌렀을 때 줄어들기
} as const;
export const sdCubic = (k: keyof typeof sdEasing) => `cubic-bezier(${sdEasing[k].join(",")})`;

/** 1층: 글자 크기 계단(px). 화면 글자 크기 설정(--text-scale)에 따라 함께 커진다 */
export const sdFontSize = {
  t1: 11, t2: 12, t3: 13, t4: 14, t5: 16, t6: 18, t7: 20, t8: 22, t9: 24, t10: 26, t11: 28, t12: 32, t13: 40, t14: 48,
} as const;
/** 글자 크기마다 짝이 되는 줄 높이(px) */
export const sdLineHeight = {
  t1: 15, t2: 16, t3: 18, t4: 19, t5: 22, t6: 24, t7: 27, t8: 30, t9: 32, t10: 35, t11: 38, t12: 43, t13: 53, t14: 64,
} as const;
export const sdFontWeight = { regular: 500, medium: 500, semibold: 600, bold: 600, heavy: 600 } as const;

/** 1층: 그림자 3단(흰 바탕 기준) — s1 살짝 뜸 · s2 떠 있는 카드 · s3 가장 위(탭 막대·시트) */
export const sdShadow = {
  s1: "0 1px 4px rgba(27,26,24,0.1)",
  s2: "0 2px 8px rgba(27,26,24,0.14)",
  s3: "0 4px 14px rgba(27,26,24,0.18)",
} as const;

/** 눌렀을 때 줄어드는 비율 — 부품 크기에 따라(작은 것은 더 줄고 큰 것은 덜 준다). 움직임 줄이기 설정이면 1 */
export function sdPressScale(widthPx: number, heightPx: number): number {
  const area = Math.max(1, widthPx * heightPx);
  if (area <= 48 * 48) return 0.92;
  if (area <= 160 * 56) return 0.96;
  if (area <= 360 * 64) return 0.97;
  return 0.985;
}

/**
 * 2층: 의미 색(솥담 ember 값). 같은 뜻에는 같은 이름만 쓴다.
 * - brand = 지금 눌러야 할 한 곳(주황, 화면당 1~2곳)
 * - safety = 불·칼·뜨거움·날고기 안내 전용(DESIGN §2: 다른 용도 금지). 지우기 같은 되돌릴 수 없는 일에는 쓰지 않는다
 */
export const sdColor = {
  bg: {
    layerBasement: "#ffffff", // 기둥 바깥
    layerDefault: "#ffffff", // 앱 바탕(위)
    layerDefaultBottom: "#ffffff", // 앱 바탕(아래)
    layerFloating: "#f7f6f4", // 카드·입력·시트
    layerFloatingPressed: "#eceae6",
    neutralWeak: "#f7f6f4", // 칩·타일 안 칸
    neutralWeakPressed: "#eceae6",
    neutralSolid: "#1b1a18", // 반전(짙은) 버튼
    neutralSolidPressed: "#3a3834",
    brandSolid: "#f7be2b",
    brandSolidPressed: "#e9b01c",
    brandWeak: "#fff5d9",
    brandWeakPressed: "#ffecb8",
    positiveWeak: "#fff5d9",
    warningWeak: "#fff5d9",
    safetyWeak: "#fdebe6",
    disabled: "#eceae6",
    overlay: "rgba(27,26,24,0.45)",
    onPhoto: "rgba(20,18,16,0.38)",
    transparentPressed: "rgba(27,26,24,0.05)",
  },
  fg: {
    neutral: "#1b1a18",
    neutralMuted: "#6e6b65",
    neutralSubtle: "#6e6b65",
    onNeutralSolid: "#ffffff",
    brand: "#80590a", // 흰 바탕 위 강조 글자(대비 6:1)
    onBrandSolid: "#1b1a18",
    positive: "#80590a",
    warning: "#e59a00", // 별점
    informative: "#1f5f99",
    safety: "#c8371a",
    disabled: "#a19d94",
    placeholder: "#6e6b65",
  },
  stroke: {
    neutralWeak: "#eceae6", // 테두리·구분선
    neutralMuted: "#eceae6",
    neutralContrast: "#b9b5ac", // 체크박스 빈 칸 테두리
    brandSolid: "#f7be2b",
    brandWeak: "#f7be2b",
    safety: "#c8371a",
    focusRing: "#80590a",
  },
} as const;

/** 3층: 버튼 크기 — 솥담은 터치 칸 48 이상을 지킨다(DESIGN §1). 보이는 높이가 48보다 작으면 터치 칸을 따로 넓힌다 */
export const sdButton = {
  xsmall: { height: 32, paddingX: sdDimension.x3, gap: sdDimension.x1_5, font: "t4", radius: 11, icon: 14 },
  small: { height: 42, paddingX: 15, gap: 7, font: "t4", radius: sdRadius.r3_5, icon: 16 },
  medium: { height: 48, paddingX: sdDimension.x5, gap: sdDimension.x1_5, font: "t5", radius: 15, icon: 18 },
  large: { height: 54, paddingX: sdDimension.x6, gap: sdDimension.x2, font: "t5", radius: 17, icon: 20 },
  xlarge: { height: 56, paddingX: sdDimension.x6, gap: sdDimension.x2, font: "t6", radius: 17, icon: 22 },
} as const;
export type SdButtonSize = keyof typeof sdButton;
/** 버튼 종류: brandSolid(화면당 1곳) · neutralSolid(밝은 반전, 두 번째 주요) · neutralWeak(대부분의 보조) · brandOutline · neutralOutline · ghost(글자만) */
export type SdButtonVariant = "brandSolid" | "neutralSolid" | "neutralWeak" | "brandOutline" | "neutralOutline" | "ghost";

export const levelLabel = localized({ EASY: "쉬움", MEDIUM: "보통", CHALLENGE: "도전" } as const);
export const themeLabel = localized({
  LOCAL: "향토요리", FESTIVE: "명절·행사 음식", ONE_BOWL: "한 그릇 요리", KIMCHI: "김치", PRESERVE: "저장·발효 음식",
  PRECISION: "정밀 계량 레시피", SCHOOL: "급식 메뉴", HEALTHY: "저염·건강",
} as const);
export const themeEmoji: Record<string, string> = { LOCAL: "🏞️", FESTIVE: "🎎", ONE_BOWL: "🍚", KIMCHI: "🥬", PRESERVE: "🫙", PRECISION: "⚖️", SCHOOL: "🏫", HEALTHY: "🥗" };
export const categoryLabel = localized({ COOKING: "요리", BAKING: "빵과 과자", FERMENTATION: "발효와 담그기" } as const);
export const safetyLabel = localized({
  KNIFE: "칼을 써요. 손을 조심해요.",
  FIRE: "불을 써요. 처음이면 어른과 함께 해요.",
  HOT: "뜨거워요. 장갑을 껴요.",
  RAW_MEAT: "날고기를 만진 손은 꼭 씻어요.",
  ALCOHOL: "술이 들어가요. 성인만 이용할 수 있어요.",
} as const);

export const countryName: Record<string, string> = localizedCountryNames({
  KR: "한국", JP: "일본", CN: "중국", FR: "프랑스", IT: "이탈리아", DE: "독일", US: "미국",
  GB: "영국", BR: "브라질", IN: "인도", MX: "멕시코", TH: "태국", VN: "베트남", ES: "스페인", GE: "조지아",
});

/** 값: 한국어 "1,490원", 다른 언어 "₩1,490" */
export const won = (n: number) => {
  const v = Math.round(n).toLocaleString(intlLocale());
  return getLocale() === "ko" ? `${v}원` : `₩${v}`;
};
