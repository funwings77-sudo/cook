/** 세계 레시피 지도 · 요리책 시간 여행 — 타입 · 엔드포인트 · 음식 종류 그림 · 지도 계산(웹 · 앱이 함께 쓴다) */
import type { Http } from "./v3api";
import type { Page, RecipeCard } from "./types";
import { localized } from "./i18n";
import { CONTINENT_CODES, type Continent } from "./continentCodes";
import { COUNTRY_PIN, REGION_PIN } from "./worldPins";
import { countryName } from "./tokens";
import { regionLabel } from "./contentWords";

export type FoodType = "SOUP" | "RICE" | "MEAT" | "SEA" | "SIDE" | "BAKE" | "DRINK" | "ETC";
export const FOOD_TYPES: FoodType[] = ["SOUP", "RICE", "MEAT", "SEA", "SIDE", "BAKE", "DRINK", "ETC"];
export const foodTypeLabel: Record<FoodType, string> = localized({
  SOUP: "국물·면", RICE: "밥", MEAT: "고기 요리", SEA: "해산물 요리", SIDE: "반찬·샐러드·소스", BAKE: "빵·디저트", DRINK: "음료", ETC: "그 밖의 요리",
});
/** 핀 색과 32×32 그림(선). 흰 선이 잘 보이게 모두 대비 4.5:1 이상 */
export const FOOD_PIN: Record<FoodType, { color: string; path: string; emoji: string }> = {
  SOUP: { color: "#d8322a", emoji: "🍜", path: "M7 15h18a9 9 0 0 1-18 0zM11 12c0-3 2-3 2-6M16 12c0-3 2-3 2-6M21 12c0-3 2-3 2-6" },
  RICE: { color: "#9a5b00", emoji: "🍚", path: "M7 16h18a9 9 0 0 1-18 0zM9 16c0-5 3-8 7-8s7 3 7 8M13 12h.1M17 11h.1M19 14h.1" },
  MEAT: { color: "#8c2f1b", emoji: "🍖", path: "M8 18c-2-6 3-11 9-11 5 0 8 4 7 9s-6 9-10 8-5-3-6-6zM14 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0" },
  SEA: { color: "#1769aa", emoji: "🐟", path: "M5 16c5-7 13-7 17 0-4 7-12 7-17 0zM22 16l5-5v10zM10 15h.1" },
  SIDE: { color: "#2f6b3a", emoji: "🥗", path: "M7 16h18a9 9 0 0 1-18 0zM10 16c-1-5 3-8 6-5 3-4 7-1 6 5M16 11v5" },
  BAKE: { color: "#a8467a", emoji: "🥐", path: "M7 20c0-7 4-11 9-11s9 4 9 11zM12 12l1 8M16 9.500v10.500M20 12l-1 8" },
  DRINK: { color: "#6b4a9e", emoji: "🥤", path: "M10 11h12l-1.500 14h-9zM9 11h14M16 11l2-6h3M11 17h10" },
  ETC: { color: "#4a5d62", emoji: "🍽️", path: "M6 21h20M8 21a8 8 0 0 1 16 0M16 13v-3M14 10h4" },
};

export interface MapDish { id: number; slug?: string | null; title: string }
export interface MapPin { code: string; count: number; main: FoodType; types: Partial<Record<FoodType, number>>; top: MapDish; regions: { name: string; count: number; main: FoodType }[] }
export interface WorldMap { total: number; countries: number; types: Partial<Record<FoodType, number>>; pins: MapPin[] }
export interface MapNamed { name: string; count: number }
export interface MapCountry {
  code: string; count: number; rank: number; ofCountries: number; withPhoto: number; withStepPhotos: number; untranslated: number;
  /** 가운데 값(오래 걸리는 발효 음식 하나가 흔들지 않게) */
  avgMinutes?: number | null; avgKcal?: number | null; quick: number;
  types: Partial<Record<FoodType, number>>; levels: Record<string, number>; methods: Record<string, number>;
  ingredients: MapNamed[]; regions: MapNamed[]; books: { code: string; title: string; year: number; about: boolean; count: number }[];
  picks: RecipeCard[]; fastest?: MapDish | null; longest?: MapDish | null;
}
export interface MapFilter { type?: FoodType; q?: string; old?: boolean; photo?: boolean }

export interface OldBook { code: string; title: string; author?: string | null; year: number; about: boolean; country: string; count: number; original: boolean; coverUrl?: string | null; units: string[] }
/** 옛 계량 한 줄: old = 원문 그대로, now = 환산한 오늘의 양, what = 재료 이름(재료 줄에서 찾았을 때만) */
export interface OldMeasure { what?: string | null; old: string; now: string; unit: string }
export interface OldShelf { total: number; books: OldBook[]; today?: { book: OldBook; recipe: RecipeCard; measures: OldMeasure[] } | null }

export function worldEndpoints({ get }: Http) {
  const f = (x: MapFilter) => ({ type: x.type, q: x.q || undefined, old: x.old || undefined, photo: x.photo || undefined });
  return {
    worldMap: {
      world: (x: MapFilter = {}) => get<WorldMap>("/world-map", f(x)),
      country: (code: string, x: MapFilter = {}) => get<MapCountry>(`/world-map/${code}`, f(x)),
      recipes: (code: string, x: MapFilter & { region?: string; page?: number; size?: number } = {}) =>
        get<Page<RecipeCard>>(`/world-map/${code}/recipes`, { ...f(x), region: x.region, page: x.page, size: x.size }),
    },
    oldBooks: {
      shelf: () => get<OldShelf>("/old-books"),
      book: (code: string, page = 0, size = 24) => get<{ book: OldBook; recipes: Page<RecipeCard> }>(`/old-books/${code}`, { page, size }),
      /** 옛 요리책 레시피가 아니면 undefined */
      measures: (recipeId: number) => get<{ book: OldBook; measures: OldMeasure[] } | undefined>(`/recipes/${recipeId}/old-measures`),
    },
  };
}

// ───────── 지도 계산 ─────────
export const MAP_W = 1000, MAP_H = 470;
/** 대륙 단추를 누르면 보여 줄 자리 [왼쪽, 위, 오른쪽, 아래] */
export const CONTINENT_VIEW: Record<Continent, readonly [number, number, number, number]> = {
  ASIA: [585, 90, 905, 300], EUROPE: [432, 48, 590, 160], AFRICA: [440, 135, 655, 400], NORTH_AMERICA: [130, 50, 385, 235], SOUTH_AMERICA: [235, 225, 415, 455], OCEANIA: [780, 265, 965, 455],
};
export const inContinent = (code: string, c: Continent | null) => !c || ` ${CONTINENT_CODES[c]} `.includes(` ${code} `);

/** 지도에 놓을 점. 충분히 키우면(zoomed) 지역이 여럿인 나라는 향토 지역으로 나뉜다. 지역이 없는 레시피는 나라 자리에 남는다 */
export function mapSpots(pins: MapPin[], cont: Continent | null, zoomed: boolean): MapSpot[] {
  const out: MapSpot[] = [];
  for (const p of pins) {
    const at = COUNTRY_PIN[p.code];
    if (!at || !inContinent(p.code, cont)) continue;
    const places = zoomed ? REGION_PIN[p.code] : undefined, rs = places ? p.regions.filter((r) => places[r.name]) : [];
    const rest = p.count - rs.reduce((a, r) => a + r.count, 0);
    if (rest > 0) out.push({ key: p.code, code: p.code, x: at[0], y: at[1], count: rest, type: p.main });
    for (const r of rs) out.push({ key: `${p.code}:${r.name}`, code: p.code, region: r.name, x: places![r.name][0], y: places![r.name][1], count: r.count, type: r.main });
  }
  return out;
}
/** 레시피 수에 따른 나라 색(레시피가 없으면 모래색) */
export const LAND = "#e9d3a6";
export const HEAT: readonly (readonly [number, string])[] = [[1000, "#e8871e"], [200, "#f7a035"], [30, "#ffb648"], [1, "#ffd184"]];
export const heat = (n: number) => HEAT.find(([m]) => n >= m)?.[1] ?? LAND;

export interface MapView { k: number; x: number; y: number }
export interface MapSpot { key: string; x: number; y: number; count: number; type: FoodType; code: string; region?: string }
export interface MapCluster { x: number; y: number; items: MapSpot[] }

export const baseScale = (w: number, h: number) => Math.min(w / MAP_W, h / MAP_H);
export const MAX_ZOOM = 60;
/** 지도가 화면 밖으로 달아나지 않게 */
export function clampView(v: MapView, w: number, h: number): MapView {
  const b = baseScale(w, h), k = Math.max(b * 0.95, Math.min(b * MAX_ZOOM, v.k));
  const c = (t: number, size: number, s: number) => Math.max(size / 2 - s * k, Math.min(size / 2, t));
  return { k, x: c(v.x, w, MAP_W), y: c(v.y, h, MAP_H) };
}
/** (px, py)를 붙잡고 f 배 */
export function zoomView(v: MapView, f: number, px: number, py: number, w: number, h: number): MapView {
  const b = baseScale(w, h), k = Math.max(b * 0.95, Math.min(b * MAX_ZOOM, v.k * f));
  return clampView({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k }, w, h);
}
/** 네모 자리가 다 보이게. top = 위에 떠 있는 제목 · 단추 높이 */
export function fitView([a, b, c, d]: readonly [number, number, number, number], w: number, h: number, pad = 40, top = 0): MapView {
  const k = Math.min((w - pad) / Math.max(c - a, 0.02), (h - top - pad) / Math.max(d - b, 0.02), baseScale(w, h) * MAX_ZOOM);
  return clampView({ k, x: w / 2 - ((a + c) / 2) * k, y: (h + top) / 2 - ((b + d) / 2) * k }, w, h);
}
export const homeView = (w: number, h: number, top = 0): MapView => fitView([20, 15, 985, 455], w, h, 8, top);
/** 가까운 핀을 묶는다. 화면 밖은 뺀다. 레시피가 많은 곳이 자리를 잡는다(차례는 부르는 쪽) */
export function clusterSpots(spots: MapSpot[], v: MapView, w: number, h: number, gap = 36): MapCluster[] {
  const out: MapCluster[] = [];
  for (const s of spots) {
    const x = s.x * v.k + v.x, y = s.y * v.k + v.y;
    if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
    const c = out.find((o) => Math.hypot(o.x - x, o.y - y) < gap);
    if (c) c.items.push(s); else out.push({ x, y, items: [s] });
  }
  return out.sort((a, b) => a.y - b.y);
}
/** 묶음을 눌렀을 때 볼 자리 */
export function spotsBox(items: { x: number; y: number }[], pad = 2): readonly [number, number, number, number] {
  const xs = items.map((i) => i.x), ys = items.map((i) => i.y);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
}
/** 핀 숫자를 짧게: 1,234 → 1.2k */
export const shortCount = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, "")}k`);
export const spotName = (s: MapSpot) => (s.region ? regionLabel(s.region) : (countryName[s.code] ?? s.code));
/** 이름이 서로 · 다른 핀과 겹치면 숨긴다(고른 곳은 늘 보인다) */
export function mapLabels(cs: MapCluster[], sel: string | null, region: string | null, big: boolean): string[] {
  const used = cs.map((c) => [c.x - 19, c.y - 19, c.x + 19, c.y + 19]);
  return cs.map((c) => {
    const s = c.items[0], one = c.items.length === 1, on = one && s.code === sel && (!region || s.region === region);
    const codes = new Set(c.items.map((x) => x.code));
    const text = one ? (on || big ? spotName(s) : "") : big && codes.size === 1 ? (countryName[s.code] ?? s.code) : "";
    if (!text) return "";
    const w = text.length * 6.8 + 4, b = [c.x - w, c.y + 20, c.x + w, c.y + 40];
    if (!on && used.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return "";
    used.push(b);
    return text;
  });
}

// ───────── 옛 요리책 ─────────
export const oldBookNote: Record<string, string> = localized({
  "turabi-1864": "런던에서 영어로 나온 튀르키예 요리책이에요. 파인트와 온스로 양을 적었어요.",
  "boston-1910": "미국 보스턴 요리학교의 책이에요. 컵과 숟가락을 평평하게 깎아 재는 방법을 널리 알렸어요.",
  "365-obiadow-1871": "제목은 '5즈워티로 차리는 점심 365가지'라는 뜻이에요. 폴란드에서 큰 사랑을 받았어요.",
  "kucharka-litewska-1913": "제목은 '리투아니아의 요리사'라는 뜻이에요. 폴란드어로 쓰였어요.",
  "kuchmistrz-nowy-1837": "제목은 '새로운 주방장'이라는 뜻이에요. 여기 있는 폴란드 책 가운데 가장 오래됐어요.",
  "sekreta-konfitur-1880": "잼과 과일즙 만드는 법만 모은 폴란드 책이에요.",
  "kuchnia-koszerna-1904": "유대교 음식 규칙에 맞춘 요리를 모은 폴란드어 책이에요.",
  "baby-placki-1908": "부활절 빵과 케이크를 모은 폴란드 책이에요.",
  "kuchnia-polska-1912": "제목은 '폴란드 요리'라는 뜻이에요. 누가 썼는지는 알려지지 않았어요.",
  "zilahy-1892": "제목은 '진짜 헝가리 요리책'이라는 뜻이에요.",
  "povarskoe-iskusstvo-1902": "제목은 '요리의 기술'이라는 뜻이에요. 푼트와 졸로트니크로 양을 적은 러시아 책이에요.",
  "ruskaya-povarnya-1816": "제목은 '러시아의 부엌'이라는 뜻이에요. 양을 거의 적지 않던 시절의 책이에요.",
  "povarennye-zapiski-1779": "여기 있는 책 가운데 가장 오래됐어요. 보르시 레시피가 실려 있어요.",
  "chinese-japanese-1914": "미국에서 나온 중국·일본 요리책이에요. 여기에는 일본 요리만 있어요.",
  "beeton-1861": "영국 가정에서 널리 읽힌 살림 책이에요.",
  "cozinheiro-nacional": "브라질 리우데자네이루에서 나온 포르투갈어 요리책이에요.",
});
/** 옛 단위: 이름과 오늘의 값 */
const unitName = localized({
  uk_pint: "파인트(영국)", uk_quart: "쿼트(영국)", us_pint: "파인트(미국)", us_quart: "쿼트(미국)", pound: "파운드", ounce: "온스", drachm: "드램", teacup: "찻잔",
  pl_funt: "푼트(폴란드)", pl_lut: "우트(폴란드)", pl_garniec: "가르니에츠(폴란드)", pl_kwarta: "크바르타(폴란드)", pl_kwaterka: "크바테르카(폴란드)", pl_kopa: "코파(폴란드)", pl_szklanka: "유리컵(폴란드)",
  ru_funt: "푼트(러시아)", ru_zolotnik: "졸로트니크(러시아)", hu_deka: "데카(헝가리)", hu_dio: "호두알만큼(헝가리)",
});
const unitNow = localized({
  uk_pint: "약 570ml", uk_quart: "약 1.1L", us_pint: "약 470ml", us_quart: "약 950ml", pound: "약 450g", ounce: "약 28g", drachm: "약 1.8g", teacup: "약 150ml로 어림했어요",
  pl_funt: "약 400g", pl_lut: "약 13g", pl_garniec: "약 4L", pl_kwarta: "약 1L", pl_kwaterka: "약 250ml", pl_kopa: "60개", pl_szklanka: "약 250ml",
  ru_funt: "약 410g", ru_zolotnik: "약 4.3g", hu_deka: "10g", hu_dio: "무게를 재지 않고 눈으로 가늠했어요",
});
export const oldUnit = (key: string): { name: string; now: string } | null => (key in unitName ? { name: (unitName as Record<string, string>)[key], now: (unitNow as Record<string, string>)[key] } : null);
