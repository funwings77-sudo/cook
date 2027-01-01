import { localized } from "./i18n";
import { CONTINENT_CODES, type Continent } from "./continentCodes";

export * from "./continentCodes";

/** 대륙 이름(OTHER = 나라를 모르는 레시피) */
export const continentLabel: Record<Continent | "OTHER", string> = localized({
  ASIA: "아시아", EUROPE: "유럽", AFRICA: "아프리카", NORTH_AMERICA: "북아메리카", SOUTH_AMERICA: "남아메리카", OCEANIA: "오세아니아", OTHER: "기타",
} as const);
export const continentEmoji: Record<Continent | "OTHER", string> = {
  ASIA: "🥢", EUROPE: "🥐", AFRICA: "🍲", NORTH_AMERICA: "🌮", SOUTH_AMERICA: "🥩", OCEANIA: "🥝", OTHER: "🌍",
};
export const CONTINENTS = Object.keys(CONTINENT_CODES) as Continent[];
