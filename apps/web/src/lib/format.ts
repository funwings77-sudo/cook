import { countryName, levelLabel, categoryLabel, t, type Category, type Level } from "@sotdam/shared";

export function flag(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code) || code.toUpperCase() === "ZZ") return "🌍";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}
/** ZZ = 나라를 정하지 않은 레시피(여러 나라 섞인 요리 등) → '기타' */
export const country = (code: string) => countryName[code] ?? (code === "ZZ" ? t("기타") : code);
export const level = (l: Level) => levelLabel[l];
export const category = (c: Category) => categoryLabel[c];
export function minutesText(m: number): string {
  if (m < 60) return t("{m}분", { m });
  const h = Math.floor(m / 60), r = m % 60;
  return r ? t("{h}시간 {r}분", { h, r }) : t("{h}시간", { h });
}
export function dateText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return t("{m}월 {d}일", { m: d.getMonth() + 1, d: d.getDate() });
}
export function dateTimeText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mi = d.getMinutes();
  return mi
    ? t("{m}월 {d}일 {h}시 {mi}분", { m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi })
    : t("{m}월 {d}일 {h}시", { m: d.getMonth() + 1, d: d.getDate(), h: d.getHours() });
}
export function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}
