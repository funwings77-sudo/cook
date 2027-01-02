import { fixJosa, getLocale } from "../i18n";

/** 놀이방을 여는 언어(설계안 7.6). 나머지 언어는 오늘의 한 솥과 기존 놀이만 */
export const GAME_LOCALES = ["ko", "en", "ja"];
let table: Record<string, string> = {}, loaded = "ko";
/** 놀이 글을 불러온다(한국어는 그대로). 놀이를 그리기 전에 기다린다 */
export async function loadGameWords(l: string): Promise<void> {
  if (l === loaded) return;
  table = l === "en" ? (await import("./words.en")).GAME_EN : l === "ja" ? (await import("./words.ja")).GAME_JA : {};
  loaded = l;
}
/** 정해진 언어로 한 줄(서버에서 쓰는 문서 제목 등. 공용 표를 건드리지 않는다) */
export async function gameWord(l: string, ko: string): Promise<string> {
  const m = l === "en" ? (await import("./words.en")).GAME_EN : l === "ja" ? (await import("./words.ja")).GAME_JA : {};
  return m[ko] ?? ko;
}
/** 놀이 안의 글. 열쇠가 한국어 문장 그대로라, 번역이 없으면 한국어로 보인다 */
export function gt(ko: string, vars?: Record<string, string | number>): string {
  const l = getLocale(), text = l === loaded ? (table[ko] ?? ko) : ko;
  const out = vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
  return l === "ko" ? fixJosa(out) : out;
}
