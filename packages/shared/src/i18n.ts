/**
 * 화면 언어(2026-12-06 사용자 요청: "언어 선택 추가 — 주요 12개 · 화면 전체").
 *
 * 쓰는 법(웹·앱 같음):
 *   t("레시피나 재료를 검색하세요")            → 지금 언어의 글자(없으면 한국어 그대로)
 *   t("{n}개를 찾았어요", { n: total })        → {이름} 자리에 값을 넣는다
 * 열쇠는 한국어 원문 그대로다(따로 이름을 짓지 않는다). 번역은 i18n/messages/<언어>.ts 에 있고,
 * tools/i18n/extract.mjs 가 코드의 t("…")를 모아 i18n/keys.json 을 만든다(번역할 목록).
 * 언어를 바꾸면 웹·앱은 화면 전체를 다시 그린다(key={locale}) — 그래서 t()는 훅이 아니라 그냥 함수다.
 * 레시피 본문(제목·재료·단계)은 원래 글 그대로 보여 준다(v6.ts RECIPE_AUTO_TRANSLATE). 요리 모드 '두 언어로 보기'만
 * 사용자가 고를 때 AI 번역(api.recipes.text)을 함께 보여 준다.
 */

export const LOCALES = [
  { code: "ko", name: "한국어", intl: "ko-KR" },
  { code: "en", name: "English", intl: "en-US" },
  { code: "ja", name: "日本語", intl: "ja-JP" },
  { code: "zh", name: "中文(简体)", intl: "zh-CN" },
  { code: "zh-Hant", name: "中文(繁體)", intl: "zh-TW" },
  { code: "es", name: "Español", intl: "es-ES" },
  { code: "fr", name: "Français", intl: "fr-FR" },
  { code: "it", name: "Italiano", intl: "it-IT" },
  { code: "de", name: "Deutsch", intl: "de-DE" },
  { code: "pt", name: "Português", intl: "pt-BR" },
  { code: "ru", name: "Русский", intl: "ru-RU" },
  { code: "tr", name: "Türkçe", intl: "tr-TR" },
  { code: "th", name: "ไทย", intl: "th-TH" },
  // 2026-12-09 사용자 요청: 레시피는 있는데 언어 선택에 없던 나라 말(대만·홍콩 · 인도 · 필리핀)
  { code: "hi", name: "हिन्दी", intl: "hi-IN" },
  { code: "fil", name: "Filipino", intl: "fil-PH" },
] as const;

export type AppLocale = (typeof LOCALES)[number]["code"];
export type Messages = Record<string, string>;

const CODES = LOCALES.map((l) => l.code) as readonly string[];
export const isAppLocale = (v: unknown): v is AppLocale => typeof v === "string" && CODES.includes(v);

/** 언어 태그 하나 → 화면 언어(모르면 null). 중국어는 번체(zh-Hant·zh-TW·zh-HK·zh-MO)와 간체를 가른다. tl(타갈로그) → fil */
export function localeOfTag(tag: string | null | undefined): AppLocale | null {
  const parts = (tag ?? "").toLowerCase().split(/[-_]/);
  const base = parts[0];
  if (base === "zh") return parts.some((p) => p === "hant" || p === "tw" || p === "hk" || p === "mo") ? "zh-Hant" : "zh";
  if (base === "tl") return "fil";
  return isAppLocale(base) ? base : null;
}

/** 기기·브라우저 언어(예: "en-US", "zh-Hans-CN")에서 가장 가까운 화면 언어. 모르면 한국어 */
export function pickLocale(tags: readonly (string | null | undefined)[]): AppLocale {
  for (const tag of tags) {
    const l = localeOfTag(tag);
    if (l) return l;
  }
  return "ko";
}

// 언어별 번역은 필요할 때 불러온다(웹 첫 화면에 12개 언어를 다 싣지 않게)
const loaders: Record<Exclude<AppLocale, "ko">, () => Promise<{ default: Messages }>> = {
  en: () => import("./i18n/messages/en"),
  ja: () => import("./i18n/messages/ja"),
  zh: () => import("./i18n/messages/zh"),
  es: () => import("./i18n/messages/es"),
  fr: () => import("./i18n/messages/fr"),
  it: () => import("./i18n/messages/it"),
  de: () => import("./i18n/messages/de"),
  pt: () => import("./i18n/messages/pt"),
  ru: () => import("./i18n/messages/ru"),
  tr: () => import("./i18n/messages/tr"),
  th: () => import("./i18n/messages/th"),
  "zh-Hant": () => import("./i18n/messages/zh-Hant"),
  hi: () => import("./i18n/messages/hi"),
  fil: () => import("./i18n/messages/fil"),
};

let current: AppLocale = "ko";
let dict: Messages = {};
const listeners = new Set<(l: AppLocale) => void>();

export const getLocale = (): AppLocale => current;
export const intlLocale = (l: AppLocale = current): string => LOCALES.find((x) => x.code === l)?.intl ?? "ko-KR";

/** 언어 이름을 화면 언어로(예: "이탈리아어"). 이름을 모르는 기기에서는 코드 그대로 */
export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames([intlLocale()], { type: "language" }).of(code) ?? code;
  } catch {
    return LOCALES.find((x) => x.code === code)?.name ?? code;
  }
}

/** 언어를 바꾼다(번역을 불러온 뒤 알린다). 불러오기에 실패하면 한국어로 둔다 */
export async function setLocale(l: AppLocale): Promise<AppLocale> {
  let next: Messages = {};
  if (l !== "ko") {
    try {
      next = (await loaders[l]()).default;
    } catch {
      l = "ko";
    }
  }
  current = l;
  dict = next;
  listeners.forEach((f) => f(l));
  return l;
}

export function onLocaleChange(f: (l: AppLocale) => void): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}

/** 화면 글자 번역. 열쇠는 한국어 원문. {이름}은 vars 값으로 바꾸고, 한국어 조사 "이(가)·을(를)…"는 앞 글자에 맞게 고른다 */
export function t(ko: string, vars?: Record<string, string | number | null | undefined>): string {
  const s = (current === "ko" ? ko : dict[ko]) || ko;
  if (!vars) return s;
  const filled = s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
  return filled === s ? filled : fixJosa(filled);
}

/*
 * 한국어 조사 고르기: 문장 안의 "이(가)·을(를)·은(는)·과(와)·(으)로"를 바로 앞 글자의 받침에 맞춰 하나로 바꾼다.
 * 앞에 따옴표·괄호가 있으면 건너뛰고 그 앞 글자를 본다. 조사 앞 띄어쓰기("{list} 이(가)")는 붙인다.
 * 숫자는 읽는 소리(일·이·삼…), 로마자는 끝 글자로 어림한다. 모르면 원래 표기를 둔다.
 */
const JOSA = /\s?(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)/g;
const SKIP = new Set(["'", '"', "’", "”", "」", "』", ")", "]", "》", "〉", " "]);
// 받침: 0 = 없음, 1 = 있음, 2 = ㄹ 받침(으로 대신 로)
function finalSound(ch: string): 0 | 1 | 2 | null {
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) {
    const jong = (c - 0xac00) % 28;
    return jong === 0 ? 0 : jong === 8 ? 2 : 1;
  }
  if (ch >= "0" && ch <= "9") return ([1, 2, 0, 1, 0, 0, 1, 2, 2, 0] as const)[+ch]; // 영 일 이 삼 사 오 육 칠 팔 구
  const l = ch.toLowerCase();
  if (l >= "a" && l <= "z") return l === "l" ? 2 : "mnkpt".includes(l) ? 1 : 0;
  return null;
}
export function fixJosa(text: string): string {
  if (!text.includes("(")) return text;
  return text.replace(JOSA, (m: string, pair: string, offset: number, all: string) => {
    let i = offset - 1;
    while (i >= 0 && SKIP.has(all[i])) i--;
    const f = i >= 0 ? finalSound(all[i]) : null;
    if (f === null) return m;
    const pick = pair === "(으)로" ? (f === 1 ? "으로" : "로")
      : pair === "이(가)" ? (f ? "이" : "가")
      : pair === "을(를)" ? (f ? "을" : "를")
      : pair === "은(는)" ? (f ? "은" : "는")
      : (f ? "과" : "와");
    return pick;
  });
}

/**
 * 번역할 글자라고 표시만 한다(그대로 돌려줌). 파일 맨 위 상수 배열처럼 화면을 그리기 전에 만들어지는 글자에 쓰고,
 * 화면에 그릴 때 t(값)으로 번역한다: const SCALES = [{ v: 1, label: tk("보통") }] … <Chip label={t(o.label)} />
 */
export const tk = <S extends string>(ko: S): S => ko;

/**
 * 한국어 이름표 묶음(예: levelLabel)을 지금 언어로 읽게 감싼다: levelLabel.EASY → t("쉬움").
 * 코드 쪽은 그대로 obj[key]로 쓰면 된다.
 */
export function localized<T extends Record<string, string>>(obj: T): T {
  return new Proxy(obj, {
    get(target, key, recv) {
      const v = Reflect.get(target, key, recv);
      return typeof v === "string" ? t(v) : v;
    },
  });
}

/** Intl.DisplayNames 가 없는 기기(안드로이드 앱)용 나라 이름표 { 언어: { 코드: 이름 } } */
let regionNames: Record<string, Record<string, string>> = {};
export const setRegionNames = (x: Record<string, Record<string, string>>) => { regionNames = x; };

/** 나라 이름: 한국어는 우리 표, 다른 언어는 Intl.DisplayNames(없으면 실어 둔 이름표 → 우리 표 번역) */
export function localizedCountryNames(ko: Record<string, string>): Record<string, string> {
  const cache = new Map<string, Intl.DisplayNames | null>();
  // 홍콩·마카오·팔레스타인은 긴 이름이 서버와 브라우저에서 다르다('홍콩(중국 특별행정구)' / '홍콩') → 짧은 이름으로 맞춘다
  const dn = (l: AppLocale, short: boolean) => {
    const k = `${l}${short ? ":short" : ""}`;
    if (!cache.has(k)) {
      try {
        cache.set(k, new Intl.DisplayNames([intlLocale(l)], { type: "region", style: short ? "short" : "long" }));
      } catch {
        cache.set(k, null);
      }
    }
    return cache.get(k) ?? null;
  };
  return new Proxy(ko, {
    get(target, key, recv) {
      const v = Reflect.get(target, key, recv);
      if (typeof key !== "string") return v;
      // 표에 없는 나라(칠레·나이지리아 …)도 이름이 나오게 — 한국어 화면이면 한국어 이름(2026-12-09: 15개 나라만 '나라로' 목록에 보이던 문제)
      if (current === "ko" && (v !== undefined || !/^[A-Z]{2}$/.test(key) || key === "ZZ")) return v;
      if (/^[A-Z]{2}$/.test(key) && key !== "ZZ") {
        try {
          const name = dn(current, key === "HK" || key === "MO" || key === "PS")?.of(key);
          if (name && name !== key) return name;
        } catch {
          /* 아래로 */
        }
        const named = regionNames[current]?.[key];
        if (named) return named;
      }
      return typeof v === "string" ? t(v) : v;
    },
  });
}
