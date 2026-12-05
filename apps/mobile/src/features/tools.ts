import type { Ionicons } from "@expo/vector-icons";

export type ToolKey =
  | "bakers" | "scale" | "hydration" | "ddt" | "bulk" | "starter" | "brine" | "units"
  | "abv" | "hydrometer" | "sugar" | "break" | "nutrient" | "makgeolli";

export const TOOLS: { key: ToolKey; title: string; sub: string; icon: keyof typeof Ionicons.glyphMap; group: "BAKE" | "FERMENT" | "LIQUOR" | "KITCHEN"; adult?: boolean }[] = [
  { key: "units", title: "계량 바꾸기", sub: "컵·큰술 → 그램", icon: "swap-horizontal-outline", group: "KITCHEN" },
  { key: "bakers", title: "베이커스 %", sub: "밀가루를 100으로 본 비율", icon: "pie-chart-outline", group: "BAKE" },
  { key: "scale", title: "반죽 양 바꾸기", sub: "원하는 총량에 맞춰 늘리고 줄이기", icon: "resize-outline", group: "BAKE" },
  { key: "hydration", title: "수화율 바꾸기", sub: "물만 조절해 질기 맞추기", icon: "water-outline", group: "BAKE" },
  { key: "ddt", title: "물 온도(DDT)", sub: "원하는 반죽 온도에 맞는 물 온도", icon: "thermometer-outline", group: "BAKE" },
  { key: "bulk", title: "1차 발효 시간", sub: "반죽 온도·스타터 양으로 추정", icon: "time-outline", group: "BAKE" },
  { key: "starter", title: "스타터 먹이", sub: "비율로 가루·물 그램", icon: "nutrition-outline", group: "BAKE" },
  { key: "brine", title: "소금물 농도", sub: "김치 절임물 %", icon: "beaker-outline", group: "FERMENT" },
  { key: "makgeolli", title: "막걸리 단·이·삼양", sub: "쌀·누룩·물 나누기와 날짜", icon: "calendar-outline", group: "LIQUOR", adult: true },
  { key: "abv", title: "알코올 도수", sub: "처음·나중 비중으로", icon: "wine-outline", group: "LIQUOR", adult: true },
  { key: "hydrometer", title: "비중계 온도 보정", sub: "잰 온도에 맞춰 바로잡기", icon: "speedometer-outline", group: "LIQUOR", adult: true },
  { key: "sugar", title: "당과 도수", sub: "잠재 도수 · 목표 도수에 필요한 당", icon: "cube-outline", group: "LIQUOR", adult: true },
  { key: "break", title: "당 1/3 분해 지점", sub: "영양제 마지막 넣을 때", icon: "git-commit-outline", group: "LIQUOR", adult: true },
  { key: "nutrient", title: "영양제 나눠 넣기", sub: "미드·과실주 일정", icon: "list-outline", group: "LIQUOR", adult: true },
];
export const GROUP_LABEL = { KITCHEN: "부엌", BAKE: "빵", FERMENT: "발효", LIQUOR: "술 빚기(성인)" } as const;
