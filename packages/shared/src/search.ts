/**
 * 찾기 자동완성 도우미(웹 · 앱 함께): 최근 검색어 목록 다루기와 제목에서 검색어 자리 찾기(굵게 표시용).
 * 저장은 각 앱이 한다(웹 localStorage · 앱 AsyncStorage) — 최근 검색어는 기기에만 둔다.
 */

import type { Course } from "./types";
import type { CookingMethod } from "./v6";

export interface RecentSearch { q: string; at: number }
export const RECENT_SEARCH_LIMIT = 15;
export const SEARCH_TERM_MAX = 40;

/** 같은 말인지 볼 열쇠: 소문자 · 띄어쓰기 없음 */
export const searchKey = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, "");

/** 보여 줄 검색어: 띄어쓰기 하나로, 40자까지 */
export function cleanSearchTerm(s: string): string {
  const t = s.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  const cps = [...t];
  return cps.length > SEARCH_TERM_MAX ? cps.slice(0, SEARCH_TERM_MAX).join("").trim() : t;
}

/** 맨 앞에 넣는다(같은 말이 있으면 그것을 지우고 앞으로). 15개까지 */
export function addRecentSearch(list: RecentSearch[], q: string, now = Date.now()): RecentSearch[] {
  const term = cleanSearchTerm(q);
  if (!term) return list;
  const k = searchKey(term);
  return [{ q: term, at: now }, ...list.filter((x) => searchKey(x.q) !== k)].slice(0, RECENT_SEARCH_LIMIT);
}

export function removeRecentSearch(list: RecentSearch[], q: string): RecentSearch[] {
  const k = searchKey(q);
  return list.filter((x) => searchKey(x.q) !== k);
}

/** 저장된 값을 믿지 않고 다듬어 읽는다(깨진 값 · 옛 모양) */
export function parseRecentSearches(v: unknown): RecentSearch[] {
  if (!Array.isArray(v)) return [];
  const out: RecentSearch[] = [];
  for (const x of v) {
    const q = typeof x === "string" ? x : x && typeof x === "object" && typeof (x as RecentSearch).q === "string" ? (x as RecentSearch).q : null;
    if (!q) continue;
    const at = x && typeof x === "object" && typeof (x as RecentSearch).at === "number" ? (x as RecentSearch).at : 0;
    if (!out.some((y) => searchKey(y.q) === searchKey(q))) out.push({ q: cleanSearchTerm(q), at });
  }
  return out.filter((x) => x.q).slice(0, RECENT_SEARCH_LIMIT);
}

// ───────── 한글 자모 ─────────
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅗㅏ", "ㅗㅐ", "ㅗㅣ", "ㅛ", "ㅜ", "ㅜㅓ", "ㅜㅔ", "ㅜㅣ", "ㅠ", "ㅡ", "ㅡㅣ", "ㅣ"];
const JONG = ["", "ㄱ", "ㄲ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", "ㄷ", "ㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ", "ㅁ", "ㅂ", "ㅂㅅ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const COMPOUND: Record<string, string> = {
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
};

/** "닭" → "ㄷㅏㄹㄱ" (겹받침·겹모음도 낱자로) */
export function toJamo(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) out += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + JONG[c % 28];
    else out += COMPOUND[ch] ?? ch;
  }
  return out;
}
const choOf = (ch: string) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; };
export const isChosungOnly = (s: string) => /^[ㄱ-ㅎ]+$/.test(s.replace(/\s+/g, ""));

/**
 * 제목에서 검색어가 맞는 자리 [시작, 끝)(글자 단위, 띄어쓰기 넘어서도). 없으면 null.
 * 그대로(대소문자 무시) → 초성("ㄱㅊ") → 입력 중인 마지막 글자("김ㅊ" → 김치, "달" → 닭) 순으로 본다.
 */
export function searchMatchRange(text: string, q: string): [number, number] | null {
  const k = searchKey(q);
  if (!k || !text) return null;
  const chars = [...text.normalize("NFC")];
  // 띄어쓰기를 뺀 글자와 원래 자리
  const idx: number[] = [];
  const flat: string[] = [];
  chars.forEach((ch, i) => { if (!/\s/.test(ch)) { idx.push(i); flat.push(ch.toLowerCase()); } });
  const qs = [...k];
  const cho = isChosungOnly(k);
  const lastJamo = toJamo(qs[qs.length - 1]);
  const hit = (s: number, exactLast: boolean) => {
    for (let i = 0; i < qs.length; i++) {
      const t = flat[s + i];
      if (t === undefined) return false;
      if (cho) { if (choOf(t) !== qs[i]) return false; continue; }
      if (i < qs.length - 1 || exactLast) { if (t !== qs[i]) return false; }
      else if (t !== qs[i] && !toJamo(t).startsWith(lastJamo)) return false;
    }
    return true;
  };
  for (const exact of [true, false]) {
    for (let s = 0; s + qs.length <= flat.length; s++) {
      if (hit(s, exact)) return [idx[s], idx[s + qs.length - 1] + 1];
    }
    if (cho) break;
  }
  return null;
}

/** 텍스트를 [앞, 맞은 곳, 뒤] 로 나눈다(맞은 곳이 없으면 null) */
export function splitSearchMatch(text: string, q: string): [string, string, string] | null {
  const r = searchMatchRange(text, q);
  if (!r) return null;
  const chars = [...text.normalize("NFC")];
  return [chars.slice(0, r[0]).join(""), chars.slice(r[0], r[1]).join(""), chars.slice(r[1]).join("")];
}

// ───────── 둘러보기(검색 화면 빈 상태: 테마 · 음식 종류 · 조리법 아이콘 원) ─────────
export const COURSE_EMOJI: Record<Course, string> = {
  RICE: "🍚", NOODLE: "🍜", MAIN: "🍖", SIDE: "🥢", SOUP: "🍲", SALAD: "🥗", BREAD: "🍞", DESSERT: "🍰", DRINK: "🍵", SAUCE: "🥫", PRESERVE: "🫙",
};
export const METHOD_EMOJI: Record<Exclude<CookingMethod, "OTHER">, string> = { BOIL: "♨️", STIR_FRY: "🍳", STEAM: "🥟", GRILL: "🔥", FRY: "🍤" };
/** 둘러보기에서 고른 것 — 찾기 화면이 그 조건으로 바로 거른다 */
export type SearchBrowse = { kind: "theme"; value: string } | { kind: "course"; value: Course } | { kind: "method"; value: CookingMethod };
