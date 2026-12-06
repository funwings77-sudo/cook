import type { Ionicons } from "@expo/vector-icons";
import { localized, tk } from "@sotdam/shared";

export type ToolKey =
  | "bakers" | "scale" | "hydration" | "ddt" | "bulk" | "starter" | "brine" | "units"
  | "abv" | "hydrometer" | "sugar" | "break" | "nutrient" | "makgeolli"
  | "dough" | "styles" | "water" | "mashph" | "sulfite" | "priming"; // v4

export const TOOLS: { key: ToolKey; title: string; sub: string; icon: keyof typeof Ionicons.glyphMap; group: "BAKE" | "FERMENT" | "LIQUOR" | "KITCHEN"; adult?: boolean }[] = [
  { key: "units", title: tk("계량 바꾸기"), sub: tk("컵·큰술 → 그램"), icon: "swap-horizontal-outline", group: "KITCHEN" },
  { key: "bakers", title: tk("베이커스 %"), sub: tk("밀가루를 100으로 본 비율"), icon: "pie-chart-outline", group: "BAKE" },
  { key: "scale", title: tk("반죽 양 바꾸기"), sub: tk("원하는 총량에 맞춰 늘리고 줄이기"), icon: "resize-outline", group: "BAKE" },
  { key: "hydration", title: tk("수화율 바꾸기"), sub: tk("물만 조절해 질기 맞추기"), icon: "water-outline", group: "BAKE" },
  { key: "ddt", title: tk("물 온도(DDT)"), sub: tk("원하는 반죽 온도에 맞는 물 온도"), icon: "thermometer-outline", group: "BAKE" },
  { key: "bulk", title: tk("1차 발효 시간"), sub: tk("반죽 온도·스타터 양으로 추정"), icon: "time-outline", group: "BAKE" },
  { key: "starter", title: tk("스타터 먹이"), sub: tk("비율로 가루·물 그램"), icon: "nutrition-outline", group: "BAKE" },
  { key: "dough", title: tk("반죽 프리셋"), sub: tk("피자·베이글·바게트·식빵 기본 배합"), icon: "pizza-outline", group: "BAKE" },
  { key: "brine", title: tk("소금물 농도"), sub: tk("김치 절임물 %"), icon: "beaker-outline", group: "FERMENT" },
  { key: "styles", title: tk("스타일표"), sub: tk("솥담 자체 기준 · 비중·도수 범위"), icon: "list-circle-outline", group: "FERMENT" },
  { key: "water", title: tk("물 미네랄 조정"), sub: tk("원하는 물에 맞춰 넣을 양"), icon: "water-outline", group: "LIQUOR", adult: true },
  { key: "mashph", title: tk("당화 pH 추정"), sub: tk("물 알칼리도·몰트 색으로"), icon: "flask-outline", group: "LIQUOR", adult: true },
  { key: "sulfite", title: tk("아황산 투입량"), sub: tk("과실주·사이더용"), icon: "eyedrop-outline", group: "LIQUOR", adult: true },
  { key: "priming", title: tk("병입 탄산 설탕"), sub: tk("병에 넣을 백설탕 양"), icon: "pint-outline", group: "LIQUOR", adult: true },
  { key: "makgeolli", title: tk("막걸리 단·이·삼양"), sub: tk("쌀·누룩·물 나누기와 날짜"), icon: "calendar-outline", group: "LIQUOR", adult: true },
  { key: "abv", title: tk("알코올 도수"), sub: tk("처음·나중 비중으로"), icon: "wine-outline", group: "LIQUOR", adult: true },
  { key: "hydrometer", title: tk("비중계 온도 보정"), sub: tk("잰 온도에 맞춰 바로잡기"), icon: "speedometer-outline", group: "LIQUOR", adult: true },
  { key: "sugar", title: tk("당과 도수"), sub: tk("잠재 도수 · 목표 도수에 필요한 당"), icon: "cube-outline", group: "LIQUOR", adult: true },
  { key: "break", title: tk("당 1/3 분해 지점"), sub: tk("영양제 마지막 넣을 때"), icon: "git-commit-outline", group: "LIQUOR", adult: true },
  { key: "nutrient", title: tk("영양제 나눠 넣기"), sub: tk("미드·과실주 일정"), icon: "list-outline", group: "LIQUOR", adult: true },
];
export const GROUP_LABEL = localized({ KITCHEN: "부엌", BAKE: "빵", FERMENT: "발효", LIQUOR: "술 빚기(성인)" } as const);
