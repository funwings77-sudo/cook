/**
 * 발효·베이킹 계산기 — 앱과 웹이 같은 공식을 쓰도록 한 벌만 둔다.
 * 결과는 '쉬운 말' 화면용 값과 '자세히 보기'용 원래 값을 함께 돌려준다.
 */

// 이 파일은 node 테스트가 바로 불러오므로 ./i18n을 가져오지 않는다. tk는 i18n.tk와 같은 표시(번역은 화면에서 t(값)).
// 숫자가 든 문장은 화면 쪽 t를 넘겨받는다(안 넘기면 한국어로 채움): hydrationEasy(pct, t)
const tk = <S extends string>(ko: S): S => ko;
type Translate = (ko: string, vars?: Record<string, string | number>) => string;
const fillKo: Translate = (ko, vars) => (vars ? ko.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] === undefined ? m : String(vars[k]))) : ko);

/** 인분 조절: 재료 그램을 비율로 바꾼다(반올림 규칙: 10g 미만 0.5g 단위, 그 외 1g). */
export function scaleGrams(grams: number, fromServings: number, toServings: number): number {
  const v = (grams * toServings) / fromServings;
  return v < 10 ? Math.round(v * 2) / 2 : Math.round(v);
}

/** 베이커스 퍼센트: 밀가루 무게를 100으로 둔 각 재료 비율. */
export function bakersPercent(flourG: number, items: Record<string, number>): Record<string, number> {
  if (flourG <= 0) throw new Error(tk("밀가루 무게는 0보다 커야 해요"));
  const out: Record<string, number> = {};
  for (const [k, g] of Object.entries(items)) out[k] = Math.round((g / flourG) * 1000) / 10;
  return out;
}

/** 수화율 → 쉬운 말("밀가루 10컵에 물 7컵"). */
export function hydrationEasy(hydrationPct: number, t: Translate = fillKo): string {
  const water = Math.round(hydrationPct / 10);
  return t("밀가루 10컵에 물 {water}컵", { water });
}

/** 희망 반죽 온도(DDT) 공식으로 필요한 물 온도. 손반죽 마찰계수 기본 2℃(스탠드믹서 ~11℃). */
export function waterTempForDDT(ddtC: number, roomC: number, flourC: number, frictionC = 2, preferment?: number): number {
  const factors = preferment === undefined ? 3 : 4;
  const sum = ddtC * factors - roomC - flourC - frictionC - (preferment ?? 0);
  return Math.round(sum * 10) / 10;
}

/** 비중(OG/FG) → 추정 알코올 도수(ABV %). 표준 근사식 (OG−FG)×131.25. */
export function abvFromGravity(og: number, fg: number): number {
  if (og < fg) throw new Error(tk("처음 비중이 나중 비중보다 커야 해요"));
  return Math.round((og - fg) * 131.25 * 10) / 10;
}
/** 화면용: "단맛이 이만큼 줄었어요" 막대 비율(0~1). */
export function sugarDropRatio(og: number, current: number, expectedFg = 1.0): number {
  const total = og - expectedFg;
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, (og - current) / total));
}

/**
 * 막걸리(단양주) 배합: 쌀 무게 기준 누룩·물. 일반적인 가정 레시피 범위
 * (누룩 쌀의 8~20%, 물 쌀의 100~200%)를 벗어나면 경고만 낸다 — 레시피를 강제하지 않는다.
 */
export function makgeolliRatio(riceG: number, nurukPct = 10, waterPct = 120) {
  const warnings: string[] = [];
  if (nurukPct < 8 || nurukPct > 20) warnings.push(tk("누룩 양이 흔히 쓰는 범위(쌀의 8~20%)를 벗어났어요"));
  if (waterPct < 100 || waterPct > 200) warnings.push(tk("물 양이 흔히 쓰는 범위(쌀의 100~200%)를 벗어났어요"));
  return {
    riceG,
    nurukG: Math.round((riceG * nurukPct) / 100),
    waterG: Math.round((riceG * waterPct) / 100),
    warnings,
  };
}

/** 발효 타임라인: 시작일 + 단계(일 단위) → 날짜별 할 일. */
export function fermentTimeline(start: Date, steps: { afterDays: number; text: string }[]) {
  return steps.map((s) => {
    const at = new Date(start.getTime() + s.afterDays * 86_400_000);
    return { at: at.toISOString(), text: s.text };
  });
}

/** 담금주·발효 레시피 안전 검사: 금지 원료(식약처 안내)와 증류 키워드를 차단한다. */
export const FORBIDDEN_INGREDIENTS = ["백선피", "만병초", "초오", "자리공"] as const;
export const DISTILLATION_KEYWORDS = ["증류", "소줏고리", "distill", "moonshine", "蒸留", "蒸馏"] as const;
export function safetyCheck(texts: string[], t: Translate = fillKo): { ok: boolean; problems: string[] } {
  const joined = texts.join(" ").toLowerCase();
  const problems: string[] = [];
  for (const w of FORBIDDEN_INGREDIENTS) if (joined.includes(w)) problems.push(t("독성 원료 '{w}'는 쓸 수 없어요", { w }));
  for (const w of DISTILLATION_KEYWORDS) if (joined.includes(w.toLowerCase())) problems.push(t("집에서 증류하는 방법은 다루지 않아요(메탄올 중독 위험)"));
  return { ok: problems.length === 0, problems };
}

/** 초성 검색: "ㄱㅊㅂㅇㅂ" → "김치볶음밥" 매칭용. */
const CHO = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
export function toChosung(s: string): string {
  return [...s].map((ch) => {
    const c = ch.charCodeAt(0) - 0xac00;
    return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
  }).join("");
}
export function matchesQuery(title: string, q: string): boolean {
  const t = title.replace(/\s/g, ""), k = q.replace(/\s/g, "");
  if (!k) return true;
  if (t.includes(k)) return true;
  return /^[ㄱ-ㅎ]+$/.test(k) && toChosung(t).includes(k);
}

// ═════════ v3 계산기 (모두 '추정' — 화면에 추정임을 표시) ═════════

/** 가정 계량 → 그램. 한국 기준 1컵 200ml, 큰술 15ml, 작은술 5ml. 재료별 밀도(gramsPerUnit)가 있으면 그것을 먼저 쓴다. */
export const HOUSEHOLD_ML: Record<string, number> = { "컵": 200, "큰술": 15, "작은술": 5, "ml": 1, "L": 1000, "cup": 240, "tbsp": 15, "tsp": 5 };
export function toGrams(amount: number, unit: string, gramsPerUnit?: Record<string, number>, densityGPerMl = 1): number | null {
  if (unit === "g") return amount;
  if (unit === "kg") return amount * 1000;
  if (gramsPerUnit?.[unit] !== undefined) return Math.round(amount * gramsPerUnit[unit] * 10) / 10;
  const ml = HOUSEHOLD_ML[unit];
  return ml === undefined ? null : Math.round(amount * ml * densityGPerMl * 10) / 10;
}
/** "1과 1/2컵", "1.5 큰술", "200g" 같은 표기를 숫자+단위로 */
export function parseAmount(text: string): { amount: number; unit: string } | null {
  const t = text.replace(/\s+/g, "").replace("과", "+").replace("반", "0.5");
  const m = t.match(/^([0-9.+/]+)(.*)$/);
  if (!m) return null;
  const amount = m[1].split("+").reduce((sum, part) => {
    if (part.includes("/")) { const [a, b] = part.split("/").map(Number); return sum + (b ? a / b : 0); }
    return sum + Number(part || 0);
  }, 0);
  return Number.isFinite(amount) && amount > 0 ? { amount, unit: m[2] || "개" } : null;
}

const FLOUR_WORDS = ["밀가루", "강력분", "중력분", "박력분", "통밀", "호밀", "쌀가루", "flour", "세몰리나"];
const WATER_EQUIV: [string[], number][] = [[["물", "water"], 1], [["우유", "milk"], 0.87], [["달걀", "계란", "egg"], 0.75], [["요거트", "yogurt"], 0.8], [["맥주"], 0.92]];
export interface FormulaLine { name: string; grams: number; pct: number; isFlour: boolean }
/** 레시피 재료 → 베이커스 포뮬러(밀가루 합 = 100%). 스타터는 절반을 밀가루·절반을 물로 본다(100% 수화 스타터 가정). */
export function bakersFormula(items: { name: string; grams: number }[]) {
  let flour = 0, water = 0;
  for (const it of items) {
    const n = it.name.toLowerCase();
    if (n.includes("스타터") || n.includes("르방") || n.includes("starter") || n.includes("levain")) { flour += it.grams / 2; water += it.grams / 2; continue; }
    if (FLOUR_WORDS.some((w) => n.includes(w))) { flour += it.grams; continue; }
    const eq = WATER_EQUIV.find(([ws]) => ws.some((w) => n.includes(w)));
    if (eq) water += it.grams * eq[1];
  }
  if (flour <= 0) return null;
  const lines: FormulaLine[] = items.map((it) => ({
    name: it.name, grams: it.grams, pct: Math.round((it.grams / flour) * 1000) / 10,
    isFlour: FLOUR_WORDS.some((w) => it.name.toLowerCase().includes(w)),
  }));
  return { flourG: Math.round(flour), hydrationPct: Math.round((water / flour) * 1000) / 10, totalG: Math.round(items.reduce((s, i) => s + i.grams, 0)), lines };
}
/** 포뮬러를 원하는 반죽 총량(또는 밀가루 양)으로 키우거나 줄인다. */
export function scaleFormula(items: { name: string; grams: number }[], target: { doughG?: number; flourG?: number }) {
  const f = bakersFormula(items);
  const total = items.reduce((s, i) => s + i.grams, 0);
  const k = target.doughG ? target.doughG / total : target.flourG && f ? target.flourG / f.flourG : 1;
  return items.map((i) => ({ name: i.name, grams: i.grams * k < 10 ? Math.round(i.grams * k * 2) / 2 : Math.round(i.grams * k) }));
}
/** 수화율만 바꾸기: 물(첫 번째 '물' 재료)만 조정한다. */
export function changeHydration(items: { name: string; grams: number }[], newPct: number) {
  const f = bakersFormula(items);
  if (!f) return items;
  const delta = ((newPct - f.hydrationPct) / 100) * f.flourG;
  let done = false;
  return items.map((i) => {
    if (!done && (i.name.includes("물") || i.name.toLowerCase().includes("water"))) { done = true; return { ...i, grams: Math.max(0, Math.round(i.grams + delta)) }; }
    return i;
  });
}
/**
 * 1차 발효 예상 시간(사워도우). 기준: 24℃·스타터 20%에서 약 5시간, 온도 10℃마다 2배(Q10≈2), 스타터 양의 제곱근에 반비례.
 * 경험식 — 반죽 상태(부피 50~75% 증가)를 보고 판단하라는 안내와 함께 보여 준다.
 */
export function bulkFermentHours(doughTempC: number, starterPct = 20, baseHours = 5) {
  const h = baseHours * Math.pow(2, (24 - doughTempC) / 10) * Math.sqrt(20 / Math.max(1, starterPct));
  return { hours: Math.round(h * 10) / 10, low: Math.round(h * 0.8 * 10) / 10, high: Math.round(h * 1.25 * 10) / 10 };
}
/** 사워도우 스타터 먹이: 비율(스타터:가루:물) → 그램 */
export function starterFeed(keepG: number, ratio: [number, number, number] = [1, 1, 1]) {
  const [s, f, w] = ratio;
  return { starterG: keepG, flourG: Math.round((keepG * f) / s), waterG: Math.round((keepG * w) / s) };
}
/** 비중계 온도 보정(보정 온도 20℃ 기본). 표준 다항식(°F 기반) 사용. */
export function hydrometerCorrection(sg: number, sampleC: number, calibC = 20) {
  const f = (c: number) => c * 9 / 5 + 32;
  const p = (t: number) => 1.00130346 - 0.000134722124 * t + 0.00000204052596 * t * t - 0.00000000232820948 * t * t * t;
  return Math.round(sg * (p(f(sampleC)) / p(f(calibC))) * 10000) / 10000;
}
/** 당 g → 잠재 알코올(%): 당 1g이 알코올 약 0.51g, 알코올 밀도 0.789 */
export function potentialAbv(sugarG: number, volumeL: number) {
  return Math.round(((sugarG / volumeL) * 0.51 / 0.789 / 10) * 10) / 10;
}
/** 목표 도수에 필요한 당 g(재료에 이미 있는 당은 빼고) */
export function sugarForAbv(targetAbv: number, volumeL: number, existingSugarG = 0) {
  return Math.max(0, Math.round((targetAbv * 10 * 0.789 / 0.51) * volumeL - existingSugarG));
}
/** 당 1/3 분해 지점: 처음 비중에서 기대 최종 비중까지의 1/3을 지났는가 */
export function sugarBreak(og: number, current: number, expectedFg = 1.0) {
  const breakAt = og - (og - expectedFg) / 3;
  return { breakAt: Math.round(breakAt * 1000) / 1000, reached: current <= breakAt };
}
/**
 * 나눠 넣는 효모 영양제 일정(미드·과실주). 일반적인 '나눠 넣기' 방식: 24·48·72시간과 당 1/3 분해 지점에 4번.
 * 총량은 경험식(비중 포인트 × 부피 × 효모 요구도)으로 추정하고, 제품 설명서 용량을 넘지 말라고 안내한다.
 */
export function nutrientSchedule(og: number, volumeL: number, need: "LOW" | "MEDIUM" | "HIGH" = "MEDIUM") {
  const points = (og - 1) * 1000;
  const factor = { LOW: 0.0075, MEDIUM: 0.009, HIGH: 0.0125 }[need];
  const totalG = Math.round(points * volumeL * factor * 10) / 10;
  const each = Math.round((totalG / 4) * 10) / 10;
  return { totalG, additions: [{ at: tk("24시간"), grams: each }, { at: tk("48시간"), grams: each }, { at: tk("72시간"), grams: each }, { at: tk("당 1/3 분해 지점"), grams: each }] };
}
/** 소금물 농도(%) = 소금 / (물+소금) */
export function brinePercent(saltG: number, waterG: number) { return Math.round((saltG / (saltG + waterG)) * 1000) / 10; }
export function saltForBrine(waterG: number, pct: number) { return Math.round((waterG * pct) / (100 - pct)); }
/**
 * 단양주·이양주·삼양주 배합. 총 쌀을 단계별로 나누고(이양 1:2, 삼양 1:2:3), 누룩은 밑술에, 물은 단계별 쌀 비율대로.
 * 날짜는 흔히 쓰는 간격(밑술 후 3일, 덧술 후 3~4일, 마지막 덧술 후 2~3주)을 기본값으로 둔다.
 */
export function multiStageBrew(totalRiceG: number, stages: 1 | 2 | 3, nurukPct = 10, waterPct = 120) {
  const split = stages === 1 ? [1] : stages === 2 ? [1, 2] : [1, 2, 3];
  const sum = split.reduce((a, b) => a + b, 0);
  const names = stages === 1 ? [tk("담금")] : stages === 2 ? [tk("밑술"), tk("덧술")] : [tk("밑술"), tk("1차 덧술"), tk("2차 덧술")];
  let day = 0;
  const steps = split.map((part, i) => {
    const riceG = Math.round((totalRiceG * part) / sum);
    const step = { name: names[i], day, riceG, nurukG: i === 0 ? Math.round((totalRiceG * nurukPct) / 100) : 0, waterG: Math.round((riceG * waterPct) / 100) };
    day += i === 0 ? 3 : 4;
    return step;
  });
  const strainDay = steps[steps.length - 1].day + (stages === 1 ? 7 : 18);
  return { steps, strainDay, totalWaterG: steps.reduce((s, x) => s + x.waterG, 0) };
}

// ═════════════════════ v4 (S2) 양조·제빵 계산기 ═════════════════════
// 공개된 화학·제빵 기본식(분자량 비율, 이산화탄소 용해도 근사식, 베이커스 퍼센트)으로 직접 작성한 계산이에요. 결과는 모두 추정치.

/** 물 속 이온 농도(ppm = mg/L) */
export interface Minerals { ca: number; mg: number; na: number; so4: number; cl: number; hco3: number }

/** 물 1L에 1g을 녹였을 때 늘어나는 이온(ppm) — 분자량 비율 */
export const SALT_PPM_PER_G_L = {
  gypsum: { ca: 232.8, so4: 557.9 }, // 황산칼슘 이수화물 CaSO4·2H2O (172.17)
  calciumChloride: { ca: 272.6, cl: 482.3 }, // 염화칼슘 이수화물 CaCl2·2H2O (147.01)
  epsom: { mg: 98.6, so4: 389.7 }, // 황산마그네슘 칠수화물 MgSO4·7H2O (246.47)
  tableSalt: { na: 393.4, cl: 606.7 }, // 염화나트륨 NaCl (58.44)
  bakingSoda: { na: 273.7, hco3: 726.3 }, // 탄산수소나트륨 NaHCO3 (84.01)
} as const;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * 물 미네랄 조정: 원래 물(source)을 목표(target)에 가깝게 만들 소금 양(g, 전체 volumeL 기준). 넣기만 하고 빼지는 못해요.
 * 순서: 탄산수소나트륨(HCO₃) → 황산마그네슘(Mg) → 소금(남은 Na) → 석고(남은 SO₄)·염화칼슘(남은 Cl) → 칼슘이 아직 모자라면
 * 목표의 SO₄가 Cl 이상이면 석고, 아니면 염화칼슘으로 채워요. result = 넣은 뒤 예상 농도(정수 ppm).
 */
export function waterAdjust(source: Minerals, target: Minerals, volumeL: number) {
  const P = SALT_PPM_PER_G_L;
  const d = (k: keyof Minerals) => target[k] - source[k];
  const bakingSoda = Math.max(0, d("hco3")) / P.bakingSoda.hco3;
  const epsom = Math.max(0, d("mg")) / P.epsom.mg;
  const tableSalt = Math.max(0, d("na") - bakingSoda * P.bakingSoda.na) / P.tableSalt.na;
  let gypsum = Math.max(0, d("so4") - epsom * P.epsom.so4) / P.gypsum.so4;
  let calciumChloride = Math.max(0, d("cl") - tableSalt * P.tableSalt.cl) / P.calciumChloride.cl;
  const caShort = d("ca") - gypsum * P.gypsum.ca - calciumChloride * P.calciumChloride.ca;
  if (caShort > 0) {
    if (target.so4 >= target.cl) gypsum += caShort / P.gypsum.ca;
    else calciumChloride += caShort / P.calciumChloride.ca;
  }
  const v = volumeL > 0 ? volumeL : 0;
  const saltsG = {
    gypsum: round1(gypsum * v), calciumChloride: round1(calciumChloride * v), epsom: round1(epsom * v),
    tableSalt: round1(tableSalt * v), bakingSoda: round1(bakingSoda * v),
  };
  const gl = (g: number) => (v > 0 ? g / v : 0);
  const result: Minerals = {
    ca: Math.round(source.ca + gl(saltsG.gypsum) * P.gypsum.ca + gl(saltsG.calciumChloride) * P.calciumChloride.ca),
    mg: Math.round(source.mg + gl(saltsG.epsom) * P.epsom.mg),
    na: Math.round(source.na + gl(saltsG.tableSalt) * P.tableSalt.na + gl(saltsG.bakingSoda) * P.bakingSoda.na),
    so4: Math.round(source.so4 + gl(saltsG.gypsum) * P.gypsum.so4 + gl(saltsG.epsom) * P.epsom.so4),
    cl: Math.round(source.cl + gl(saltsG.calciumChloride) * P.calciumChloride.cl + gl(saltsG.tableSalt) * P.tableSalt.cl),
    hco3: Math.round(source.hco3 + gl(saltsG.bakingSoda) * P.bakingSoda.hco3),
  };
  return { saltsG, result };
}

/**
 * 당화 pH 추정(화면에 '추정'으로 표시). 단순 선형 근사:
 *  증류수 기준 pH ≈ 5.75 − 0.0065 × 곡물 평균 색(EBC) — 밝은 몰트 5.7 안팎, 진한 몰트가 많을수록 낮아져요.
 *  물의 알칼리도(ppm, CaCO₃ 기준) 10ppm마다 약 +0.03(물:곡물 3L/kg 기준, 물이 많을수록 비례해서 커짐).
 *  결과는 4.5~6.5 사이로 자르고 소수 둘째 자리까지.
 */
export function mashPh(waterAlkalinityPpm: number, grainColorEbc: number, grainKg: number, waterL: number): number {
  const base = 5.75 - 0.0065 * Math.max(0, grainColorEbc);
  const ratio = grainKg > 0 && waterL > 0 ? waterL / grainKg : 3;
  const ph = base + 0.003 * waterAlkalinityPpm * (ratio / 3);
  return round2(Math.min(6.5, Math.max(4.5, ph)));
}

/** 아황산 투입량: 메타중아황산칼륨은 무게의 57.6%가 SO₂ → g = L × ppm ÷ 1000 ÷ 0.576 (소수 둘째 자리) */
export function sulfiteDose(volumeL: number, freeSo2Ppm: number) {
  return { kmetaG: round2(Math.max(0, volumeL) * Math.max(0, freeSo2Ppm) / 1000 / 0.576) };
}

/**
 * 병입 탄산용 설탕(백설탕) 양.
 *  이미 녹아 있는 CO₂(부피) ≈ 3.0378 − 0.050062·°F + 0.00026555·°F² (발효가 끝난 맥주 온도 기준 근사식)
 *  설탕 1g/L ≈ CO₂ 0.26부피 → 1부피당 3.84g/L(설탕 1g → CO₂ 0.514g, CO₂ 1부피 ≈ 1.977g/L)
 */
export function primingSugar(volumeL: number, beerTempC: number, targetCo2Vol: number) {
  const f = beerTempC * 9 / 5 + 32;
  const residual = 3.0378 - 0.050062 * f + 0.00026555 * f * f;
  return { sugarG: Math.round(Math.max(0, targetCo2Vol - residual) * Math.max(0, volumeL) * 3.84) };
}

/** 반죽 프리셋(베이커스 퍼센트, 밀가루 = 100) — 가정용 오븐 기준 일반적인 배합 */
const DOUGH_PRESETS: Record<"PIZZA" | "BAGEL" | "BAGUETTE" | "SHOKUPAN", [string, number][]> = {
  PIZZA: [[tk("밀가루(강력분)"), 100], [tk("물"), 63], [tk("소금"), 2.5], [tk("인스턴트 이스트"), 0.3], [tk("올리브유"), 2]],
  BAGEL: [[tk("강력분"), 100], [tk("물"), 56], [tk("설탕(또는 꿀)"), 4], [tk("소금"), 2], [tk("인스턴트 이스트"), 1]],
  BAGUETTE: [[tk("밀가루(중강력분)"), 100], [tk("물"), 70], [tk("소금"), 2], [tk("인스턴트 이스트"), 0.6]],
  SHOKUPAN: [[tk("강력분"), 100], [tk("우유"), 45], [tk("물"), 25], [tk("설탕"), 8], [tk("버터"), 8], [tk("소금"), 1.8], [tk("인스턴트 이스트"), 1.5]],
};
export function doughPreset(kind: "PIZZA" | "BAGEL" | "BAGUETTE" | "SHOKUPAN", flourG: number): { name: string; grams: number }[] {
  const rows = DOUGH_PRESETS[kind];
  if (!rows) return [];
  return rows.map(([name, pct]) => {
    const g = (flourG * pct) / 100;
    return { name, grams: g >= 10 ? Math.round(g) : round1(g) };
  });
}

/**
 * 장보기 목록의 재료가 내 냉장고에 이미 있나: 띄어쓰기를 빼고 같으면, 또는 두 글자 이상인 쪽이 다른 쪽 이름에 들어 있으면 있다고 본다.
 * ("대파" ↔ "대파 흰 부분"은 같고, 한 글자 "파"가 "양파"에 들어 있는 것은 치지 않는다)
 */
export function pantryHas(item: string, pantry: readonly string[]): boolean {
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const a = norm(item);
  if (!a) return false;
  return pantry.some((p) => {
    const b = norm(p);
    if (!b) return false;
    if (a === b) return true;
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    return short.length >= 2 && long.includes(short);
  });
}
