import { localizeAmount, parseAmount, scaleGrams, t, toGrams, type Ingredient } from "@sotdam/shared";

const FRACTIONS: [number, string][] = [[0.25, "1/4"], [0.33, "1/3"], [0.5, "1/2"], [0.67, "2/3"], [0.75, "3/4"]];

/** 1.5 → "1과 1/2", 0.5 → "1/2", 2 → "2" (가정 계량은 분수로 읽기 쉽게) */
export function niceNumber(n: number): string {
  const whole = Math.floor(n + 1e-6);
  const frac = n - whole;
  if (frac < 0.12) return String(whole || (n > 0 ? t("조금") : 0));
  if (frac > 0.88) return String(whole + 1);
  const f = FRACTIONS.reduce((a, b) => (Math.abs(b[0] - frac) < Math.abs(a[0] - frac) ? b : a));
  return whole ? t("{whole}과 {frac}", { whole, frac: f[1] }) : f[1];
}

/** 인분이 바뀌면 가정 계량도 같은 비율로("2개" ×1.5 → "3개"). 못 읽는 표기는 "×1.5"를 붙인다. */
export function scaleHousehold(text: string, factor: number): string {
  if (factor === 1) return text;
  const p = parseAmount(text);
  if (!p) return `${text} ×${Math.round(factor * 10) / 10}`;
  return `${niceNumber(p.amount * factor)}${p.unit}`;
}

/** 그램으로 보기: 레시피 그램 → 없으면 가정 계량을 toGrams로 바꾼 '약 N g'. 바꿀 수 없으면 null. */
export function gramsOf(i: Ingredient, from: number, to: number): string | null {
  if (i.grams) return `${scaleGrams(i.grams, from, to)}g`;
  const p = parseAmount(i.household);
  if (!p) return null;
  const g = toGrams(p.amount, p.unit);
  return g === null ? null : t("약 {g}g", { g: scaleGrams(g, from, to) });
}

export function amountText(i: Ingredient, mode: "HOUSEHOLD" | "METRIC", from: number, to: number): string {
  if (mode === "METRIC") return gramsOf(i, from, to) ?? localizeAmount(scaleHousehold(i.household, to / from));
  return localizeAmount(scaleHousehold(i.household, to / from));
}
