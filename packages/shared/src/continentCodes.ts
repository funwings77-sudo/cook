/**
 * 나라 코드(ISO 3166-1) → 여섯 대륙. 유엔 통계국 지역 구분(M49)을 따른다:
 * 튀르키예 · 조지아 · 아르메니아 · 아제르바이잔 · 키프로스 · 중동 = 아시아, 러시아 = 유럽, 중앙아메리카 · 카리브해 = 북아메리카.
 */
export const CONTINENT_CODES = {
  ASIA: "AE AF AM AZ BD BH BN BT CN CY GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE",
  EUROPE: "AD AL AT AX BA BE BG BY CH CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK",
  AFRICA: "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW IO KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TF TG TN TZ UG YT ZA ZM ZW",
  NORTH_AMERICA: "AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI",
  SOUTH_AMERICA: "AR BO BR BV CL CO EC FK GF GS GY PE PY SR UY VE",
  OCEANIA: "AS AU CC CK CX FJ FM GU HM KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS",
} as const;

export type Continent = keyof typeof CONTINENT_CODES;

const OF = new Map<string, Continent>(
  (Object.entries(CONTINENT_CODES) as [Continent, string][]).flatMap(([k, v]) => v.split(" ").map((c): [string, Continent] => [c, k])),
);

/** 나라 코드의 대륙. 모르는 코드(ZZ 등)는 OTHER */
export const continentOf = (code: string): Continent | "OTHER" => OF.get(code.toUpperCase()) ?? "OTHER";

/** 나라 목록을 대륙별로 묶는다(안의 차례는 그대로). 여섯 대륙은 늘 있고, OTHER 는 있을 때만 */
export function groupByContinent(codes: string[]): { key: Continent | "OTHER"; countries: string[] }[] {
  const keys: (Continent | "OTHER")[] = [...(Object.keys(CONTINENT_CODES) as Continent[]), "OTHER"];
  return keys.map((key) => ({ key, countries: codes.filter((c) => continentOf(c) === key) })).filter((g) => g.key !== "OTHER" || g.countries.length > 0);
}

/** 고른 나라가 한 대륙의 나라 전부와 같으면 그 대륙(요약에 '유럽'이라고만 적으려고) */
export function wholeContinent(picked: string[], all: string[]): Continent | "OTHER" | null {
  if (picked.length < 2) return null;
  const key = continentOf(picked[0]);
  const members = all.filter((c) => continentOf(c) === key);
  return members.length === picked.length && members.every((c) => picked.includes(c)) ? key : null;
}

/** 주소 · API 의 나라 값('KR,JP') → 나라 코드 목록 */
export const parseCountries = (v?: string | null): string[] => [...new Set((v ?? "").split(",").map((x) => x.trim().toUpperCase()).filter(Boolean))];
