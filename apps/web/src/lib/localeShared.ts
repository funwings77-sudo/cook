/**
 * 화면 언어 — 서버와 브라우저가 같이 쓰는 것(쿠키 이름·브랜드 이름·og:locale).
 * 서버 전용(쿠키 읽기·번역 불러오기)은 serverLocale.ts 에 있다.
 */
import type { AppLocale } from "@sotdam/shared";

/** 고른 언어를 담는 쿠키·localStorage 열쇠(같은 이름) */
export const LOCALE_COOKIE = "sotdam.locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1년

/** 브랜드 이름: 한국어는 "솥담", 다른 언어는 "Sotdam"(번역하지 않는다) */
export const brandName = (l: AppLocale): string => (l === "ko" ? "솥담" : "Sotdam");

/** 페이지 제목 뒤에 붙는 꼬리(" | 솥담") — 루트 레이아웃 title.template 과 같아야 한다 */
export const TITLE_SEP = " | ";

const OG: Record<AppLocale, string> = {
  ko: "ko_KR", en: "en_US", ja: "ja_JP", zh: "zh_CN", es: "es_ES", fr: "fr_FR",
  it: "it_IT", de: "de_DE", pt: "pt_BR", ru: "ru_RU", tr: "tr_TR", th: "th_TH",
  "zh-Hant": "zh_TW", hi: "hi_IN", fil: "fil_PH",
};
export const ogLocale = (l: AppLocale): string => OG[l] ?? "ko_KR";

/** 브라우저에서 쿠키에 언어를 적는다(다음 요청부터 서버가 제목·lang 을 이 언어로 그린다) */
export function writeLocaleCookie(l: AppLocale) {
  try {
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
  } catch {
    /* 쿠키 없음 */
  }
}
