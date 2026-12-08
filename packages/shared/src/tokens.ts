import { intlLocale, localized, localizedCountryNames } from "./i18n";
/**
 * 디자인 토큰 — 「세계 레시피 앱 UI/UX 설계」 기준 + 2026 트렌드 보정.
 * 색은 뜻이 정해져 있다: 같은 뜻에는 같은 색만.
 */
export const color = {
  olive: "#1f3a2e", // 브랜드 면, 이어 하기 카드, 가진 재료 체크
  oliveDeep: "#14261e",
  ink: "#111413", // 본문, 주요 행동 버튼, 탭 막대
  saffron: "#f0b429", // 지금 눌러야 할 한 곳 (화면당 1곳)
  stone: "#f2f0eb", // 카드·입력 바탕, 벤토 타일
  paper: "#fbfaf7", // 앱 배경
  tomato: "#e4572e", // 안전 안내 전용 — 다른 용도 금지
  muted: "#5b605c",
  line: "#e6e5e0",
  tileCream: "#e9e5dc",
  tileButter: "#f3e3bf",
  tileSage: "#dfe6df",
  // 요리 모드(다크)
  cookBg: "#0f1311",
  cookCard: "#1a1f1c",
  cookLine: "#262c28",
  cookText: "#f2f2ee",
  cookMuted: "#9ba19c",
  cookWarn: "#ffb39e",
  ok: "#7fd09b",
} as const;

export const radius = { device: 36, sheet: 28, button: 28, card: 22, chip: 20, small: 14 } as const;

/** v6.1 화면 스타일(DESIGN.md 12장): 따뜻한 갈색 바탕 + 주황 강조. 11장 dine의 색을 대신한다. */
export const ember = {
  bg: "#1a1411", bgBottom: "#120e0c", surface: "#241c18", surface2: "#2e2520", line: "rgba(255,236,220,0.10)",
  text: "#f6efe9", muted: "#b3a69c", faint: "#857870",
  accent: "#f26a1b", onAccent: "#ffffff", accentSoft: "rgba(242,106,27,0.14)", star: "#f5a524",
  sage: "#8fb07c", tomato: "#ff6b4a", backdrop: "#0a0807",
  photoPlaceholder: "#2a2018",
  appWidth: 440,
} as const;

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
export const space = { screenX: 18, block: 12, blockLg: 16, unit: 4 } as const;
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

export const won = (n: number) => `₩${Math.round(n).toLocaleString(intlLocale())}`;
