/**
 * 화면 언어(2026-12-06 사용자 요청: "언어 선택 추가 — 주요 12개 · 화면 전체").
 *
 * 쓰는 법(웹·앱 같음):
 *   t("레시피나 재료를 검색하세요")            → 지금 언어의 글자(없으면 한국어 그대로)
 *   t("{n}개를 찾았어요", { n: total })        → {이름} 자리에 값을 넣는다
 * 열쇠는 한국어 원문 그대로다(따로 이름을 짓지 않는다). 번역은 i18n/messages/<언어>.ts 에 있고,
 * tools/i18n/extract.mjs 가 코드의 t("…")를 모아 i18n/keys.json 을 만든다(번역할 목록).
 * 언어를 바꾸면 웹·앱은 화면 전체를 다시 그린다(key={locale}) — 그래서 t()는 훅이 아니라 그냥 함수다.
 * 레시피 본문(제목·재료·단계)은 화면 언어로 바꾸지 않는다(사람이 쓴 글). 요리 모드만 '두 언어로 보기'에서
 * 단계·준비물을 AI 번역으로 함께 보여 준다(api.recipes.text — 'AI 번역'으로 표시).
 */

export const LOCALES = [
  { code: "ko", name: "한국어", intl: "ko-KR" },
  { code: "en", name: "English", intl: "en-US" },
  { code: "ja", name: "日本語", intl: "ja-JP" },
  { code: "zh", name: "中文(简体)", intl: "zh-CN" },
  { code: "es", name: "Español", intl: "es-ES" },
  { code: "fr", name: "Français", intl: "fr-FR" },
  { code: "it", name: "Italiano", intl: "it-IT" },
  { code: "de", name: "Deutsch", intl: "de-DE" },
  { code: "pt", name: "Português", intl: "pt-BR" },
  { code: "ru", name: "Русский", intl: "ru-RU" },
  { code: "tr", name: "Türkçe", intl: "tr-TR" },
  { code: "th", name: "ไทย", intl: "th-TH" },
] as const;

export type AppLocale = (typeof LOCALES)[number]["code"];
export type Messages = Record<string, string>;

const CODES = LOCALES.map((l) => l.code) as readonly string[];
export const isAppLocale = (v: unknown): v is AppLocale => typeof v === "string" && CODES.includes(v);

/** 기기·브라우저 언어(예: "en-US", "zh-Hans-CN")에서 가장 가까운 화면 언어. 모르면 한국어 */
export function pickLocale(tags: readonly (string | null | undefined)[]): AppLocale {
  for (const tag of tags) {
    const base = (tag ?? "").toLowerCase().split(/[-_]/)[0];
    if (isAppLocale(base)) return base;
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
};

let current: AppLocale = "ko";
let dict: Messages = {};
const listeners = new Set<(l: AppLocale) => void>();

export const getLocale = (): AppLocale => current;
export const intlLocale = (l: AppLocale = current): string => LOCALES.find((x) => x.code === l)?.intl ?? "ko-KR";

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

/** 화면 글자 번역. 열쇠는 한국어 원문. {이름}은 vars 값으로 바꾼다 */
export function t(ko: string, vars?: Record<string, string | number | null | undefined>): string {
  const s = (current === "ko" ? ko : dict[ko]) || ko;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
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

/** 나라 이름: 한국어는 우리 표, 다른 언어는 Intl.DisplayNames(없으면 우리 표 번역) */
export function localizedCountryNames(ko: Record<string, string>): Record<string, string> {
  const cache = new Map<string, Intl.DisplayNames | null>();
  const dn = (l: AppLocale) => {
    if (!cache.has(l)) {
      try {
        cache.set(l, new Intl.DisplayNames([intlLocale(l)], { type: "region" }));
      } catch {
        cache.set(l, null);
      }
    }
    return cache.get(l) ?? null;
  };
  return new Proxy(ko, {
    get(target, key, recv) {
      const v = Reflect.get(target, key, recv);
      if (typeof key !== "string" || current === "ko") return v;
      if (/^[A-Z]{2}$/.test(key) && key !== "ZZ") {
        try {
          const name = dn(current)?.of(key);
          if (name && name !== key) return name;
        } catch {
          /* 아래로 */
        }
      }
      return typeof v === "string" ? t(v) : v;
    },
  });
}
