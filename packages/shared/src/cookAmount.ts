import { localizeAmount } from "./contentWords";
import { t, tk } from "./i18n";
import { parseAmount } from "./calc";
import type { Ingredient } from "./types";

/**
 * 재료 분량을 숟가락 · 컵과 g · ml(1,000 이상은 kg · L)로 함께 보여 준다(DESIGN §22).
 * 1컵 200ml · 1큰술 15ml · 1작은술 5ml. 글에 g·ml 이 적혀 있으면 그 값을 쓰고, 셈한 값에는 "약"을 붙인다.
 */
const ML: [RegExp, number][] = [[/^(?:큰술|숟가락|스푼|T|Ts|Tbsp)/, 15], [/^(?:작은술|티스푼|t|ts|tsp)(?![a-z])/, 5], [/^컵/, 200], [/^홉/, 180], [/^되/, 1800], [/^(?:ml|mL|cc|ML)/, 1], [/^(?:L|l|리터)/, 1000]];
const LIQUID = /(?<![나해건채])물$|생수|육수|국물|우유|두유|간장|식초|기름|오일|식용유|올리브유|맛술|미림|청주|요리술|와인|즙$|주스|액젓|소스$|시럽|꿀|물엿|올리고당|매실청|생크림|휘핑크림|코코넛 ?밀크|탄산수|맥주|엑스트랙트|다시$|쓰유/;
const DENSITY: [RegExp, number][] = [[/고춧가루|후추|후춧가루|파프리카|커민|카레|강황|계피|계핏|코코아|허브|오레가노|바질|타임|가루$/, 0.5], [/소금/, 1.2], [/설탕/, 0.85], [/깨/, 0.6], [/꿀|물엿|올리고당|조청|시럽|청$/, 1.4], [/된장|고추장|쌈장|춘장|굴소스|미소/, 1.15], [/간장|액젓/, 1.1], [/기름|오일|유$|버터/, 0.9], [/밀가루|전분|녹말|빵가루/, 0.6]];
const PINCH = /소금|설탕|후추|후춧|가루|깨|시즈닝|허브|너트메그|넛멕|정향|오레가노|타임|바질|커민/;
/** 개수 표기의 대략 무게(g) — 서버 값이 없을 때만 */
const EACH: [RegExp, string, number][] = [
  [/월계수/, "장|잎|개", 0.2], [/통?생강/, "쪽|톨|조각|개", 8], [/마늘/, "쪽|톨|알|개", 5], [/마늘/, "통", 40], [/^무$/, "개", 1000], [/^무$/, "토막", 200], [/유부/, "장|개", 20], [/레몬/, "개", 100], [/라임/, "개", 70], [/오렌지/, "개", 200],
  [/토란/, "개|알", 50], [/우엉/, "대|개|뿌리", 150], [/팔각/, "개", 1], [/정향/, "개|알", 0.1], [/곤약/, "장|개|모", 250], [/^닭(?:고기)?$|통닭|생닭/, "마리", 1000], [/영계/, "마리", 500], [/식빵/, "장|쪽", 35], [/^(?:생|깐)?밤$/, "개|알|톨", 15],
  [/바나나/, "개", 100], [/셀러리/, "대|줄기|개", 40], [/단호박/, "개|통", 800], [/고등어/, "마리", 400], [/팽이/, "봉지?|팩", 150], [/느타리/, "봉지?|팩", 200], [/아보카도/, "개", 200], [/쪽파|실파/, "단", 300], [/쪽파|실파/, "대|줄기|뿌리", 10], [/대파/, "대|뿌리|줄기", 100],
  [/배추/, "포기|통", 2500], [/양배추/, "통|개", 1500], [/시금치|부추|미나리|쑥갓|열무/, "단", 300], [/계피/, "개|대|조각", 3], [/베이컨/, "장|줄", 20], [/전복/, "마리|개", 80], [/양하/, "개", 15], [/유자/, "개", 100], [/콩나물|숙주/, "봉지?", 300], [/꽃게/, "마리", 250], [/달걀|계란/, "개|알", 50],
  [/멸치/, "마리|개", 1.5], [/홍합|바지락|조개/, "개|마리", 15], [/연근/, "개|마디", 200], [/샬롯/, "개", 30], [/양파/, "개|알", 200], [/당근/, "개", 150], [/감자/, "개|알", 150], [/바닐라빈/, "개", 3], [/젤라틴/, "장", 2], [/아스파라거스/, "대|줄기|개", 20], [/타임|로즈마리|파슬리|고수|바질|딜/, "줄기|대", 1.5], [/바질|깻잎|차조기/, "장|잎", 1],
];
const VULGAR: Record<string, string> = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };
const plain = (s: string) => s.replace(/(\d)?\s*([½⅓⅔¼¾⅛⅜⅝⅞])/g, (_, a: string | undefined, b: string) => (a ? `${a}+${VULGAR[b]}` : VULGAR[b])).replace(/^(?:약|대략|큰 것|작은 것|중간 것|중간 크기)\s*/, "").replace(/^한 ?(?=꼬집|줌|컵|큰술|작은술|개|쪽)/, "1").replace(/(\d)\s*(?:과|와)\s*(\d+\/\d+)/g, "$1+$2").trim();

const FR: [number, string][] = [[0.25, "1/4"], [1 / 3, "1/3"], [0.5, "1/2"], [2 / 3, "2/3"], [0.75, "3/4"]];
function nice(n: number): string {
  const w = Math.floor(n + 1e-6), f = n - w;
  if (f < 0.12) return String(w || Math.round(n * 100) / 100);
  if (f > 0.88) return String(w + 1);
  const b = FR.reduce((x, y) => (Math.abs(y[0] - f) < Math.abs(x[0] - f) ? y : x))[1];
  return w ? t("{whole}과 {frac}", { whole: w, frac: b }) : b;
}
const round = (n: number) => (n < 1 ? Math.round(n * 10) / 10 : n < 10 ? Math.round(n * 2) / 2 : n < 100 ? Math.round(n) : Math.round(n / 5) * 5);
export const gramText = (g: number) => (g >= 1000 ? `${Math.round(g / 10) / 100}kg` : `${round(g)}g`);
export const mlText = (m: number) => (m >= 1000 ? `${Math.round(m / 10) / 100}L` : `${round(m)}ml`);
const density = (name: string) => DENSITY.find(([re]) => re.test(name))?.[1] ?? 1;

export interface CookAmount {
  /** 레시피에 적힌 분량(인분에 맞춤) */
  main: string;
  /** "약 30ml · 33g"처럼 정확히 재는 값. 없으면 빈 값 */
  exact?: string;
  /** "약간 · 적당량"을 풀어 쓴 말(번역 열쇠) */
  how?: string;
}
export function cookAmount(i: Pick<Ingredient, "name" | "household" | "grams">, ratio = 1): CookAmount {
  const raw = (i.household ?? "").trim();
  const name = i.name.replace(/\([^)]*\)/g, "").trim();
  const src = plain(raw.replace(/\([^)]*\)/g, " ").trim());
  // "2~3개"는 앞뒤 값을 함께 셈한다
  const span = src.match(/^([\d.+/]+)\s*[~∼-]\s*([\d.+/]+\s*[^\d~]+)$/);
  const p = src ? parseAmount(span ? span[2] : src) : null;
  const low = span && p ? parseAmount(span[1] + p.unit) : null;
  const liquid = LIQUID.test(name);
  const same = Math.abs(ratio - 1) < 1e-6;
  const main = localizeAmount(same ? raw : p ? `${low ? `${nice(low.amount * ratio)}~` : ""}${/^(?:g|kg|ml|mL|L|cc)/.test(p.unit) ? round(p.amount * ratio) : nice(p.amount * ratio)}${p.unit}` : raw ? `${raw} ×${Math.round(ratio * 10) / 10}` : "");
  if (!p) {
    if (/꼬집|약간|조금|입맛|취향|기호|간 ?맞/.test(raw) || !raw) {
      if (PINCH.test(name)) return { main, how: tk("엄지와 검지로 살짝 집은 만큼(약 0.5g)부터 넣고 맛을 봐요") };
      if (liquid) return { main, how: tk("작은술 하나(5ml)부터 넣고 맛을 봐요") };
      return { main, how: raw ? tk("맛을 보며 조금씩 넣어요") : undefined };
    }
    if (/적당|넉넉|필요한|원하는/.test(raw)) {
      if (/튀김/.test(name + raw)) return { main, how: tk("재료가 푹 잠길 만큼(냄비 깊이의 절반까지만) 부어요") };
      if (/기름|식용유|오일|버터/.test(name)) return { main, how: tk("팬 바닥에 얇게 퍼질 만큼(약 1큰술, 15ml)부터 써요") };
      if (PINCH.test(name)) return { main, how: tk("엄지와 검지로 살짝 집은 만큼(약 0.5g)부터 넣고 맛을 봐요") };
      return { main, how: tk("먹을 사람 수를 보고 알맞게 준비해요") };
    }
    return { main, exact: i.grams ? t("약 {g}", { g: gramText(i.grams * ratio) }) : undefined };
  }
  // 적힌 g·ml 이 있으면 그 값이 기준
  const written = raw.match(/([\d.,]+)\s*(kg|g|ml|mL|ML|cc|L)(?![a-zA-Z])/);
  const wv = written ? Number(written[1].replace(/,/g, "")) * (/^(?:kg|L)$/.test(written[2]) ? 1000 : 1) * ratio : undefined;
  const unitMl = /(?:큰술|작은술)$/.test(p.unit) || !/[(]/.test(p.unit) ? ML.find(([re]) => re.test(p.unit))?.[1] : undefined;
  const out: string[] = [];
  const grams = i.grams ? i.grams * ratio : undefined;
  if (written && wv !== undefined && !Number.isNaN(wv)) {
    const isG = /g$/.test(written[2]);
    if (isG && !/큰술|작은술|컵|개/.test(raw)) {
      // g 만 적힌 양념은 저울이 없어도 되게 숟가락으로도
      const spoon = spoonText(wv, name);
      if (/^물$/.test(name)) out.push(mlText(wv));
      if (spoon) out.push(spoon);
    } else if (!isG && grams && !liquid) out.push(gramText(grams));
    if (!same && /\(/.test(raw)) out.unshift(isG ? gramText(wv) : mlText(wv));
  } else if (unitMl) {
    const ml = ((p.amount + (low?.amount ?? p.amount)) / 2) * unitMl * ratio;
    if (liquid) { out.push(mlText(ml)); if (grams && !/^물$|물$/.test(name)) out.push(gramText(grams)); }
    else { if (grams) out.push(gramText(grams)); out.push(mlText(ml)); }
  } else if (/꼬집/.test(p.unit)) out.push(gramText(0.5 * p.amount * ratio));
  else {
    const each = EACH.find(([re, u]) => re.test(name) && new RegExp(`^(?:${u})`).test(p.unit))?.[2];
    const g = grams ?? (each ? each * p.amount * ratio : undefined);
    if (g) out.push(low && !grams && each ? `${gramText(each * low.amount * ratio)}~${gramText(g)}` : gramText(g));
  }
  return { main, exact: out.length ? t("약 {g}", { g: out.join(" · ") }) : undefined };
}

const SPOONABLE = /소금|설탕|간장|된장|고추장|고춧가루|식초|후추|후춧|기름|식용유|올리브유|오일|맛술|미림|청주|깨|꿀|물엿|올리고당|시럽|소스|케첩|마요|머스터드|겨자|액젓|전분|녹말|다진|즙|가루|매실청|조청|이스트|베이킹/;
function spoonText(g: number, name: string): string | undefined {
  if (!SPOONABLE.test(name) || /밀가루|쌀가루|강력분|박력분|중력분|튀김가루/.test(name)) return undefined;
  const tsp = g / density(name) / 5;
  if (tsp < 0.2) return LIQUID.test(name) ? undefined : localizeAmount("1꼬집"); // 물 양념은 꼬집으로 집을 수 없다
  if (tsp > 36) return undefined;
  return localizeAmount(tsp < 2.8 ? `${nice(Math.max(0.25, Math.round(tsp * 4) / 4))}작은술` : `${nice(Math.round((tsp / 3) * 2) / 2)}큰술`);
}
