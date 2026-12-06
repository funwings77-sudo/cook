"use client";

import { Fragment, useEffect, useState } from "react";
import { isAppLocale, onLocaleChange, pickLocale, setLocale, type AppLocale } from "@sotdam/shared";

const KEY = "sotdam.locale";

/** 고른 언어를 이 기기에 저장하고 바꾼다(화면 전체가 다시 그려진다) */
export async function changeLocale(l: AppLocale) {
  try { localStorage.setItem(KEY, l); } catch { /* 저장소 없음 */ }
  await setLocale(l);
}

/**
 * 화면 언어 문지기: 저장한 언어(없으면 브라우저 언어)를 불러오고, 언어가 바뀌면 아래를 통째로 다시 그린다(key).
 * 서버는 한국어로 그리고, 다른 언어면 화면에 붙은 뒤 바꾼다.
 */
export function LocaleGate({ children }: { children: React.ReactNode }) {
  const [loc, setLoc] = useState<AppLocale>("ko");
  useEffect(() => {
    const off = onLocaleChange(setLoc);
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* 저장소 없음 */ }
    const want = isAppLocale(saved) ? saved : pickLocale(typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language]);
    if (want !== "ko") void setLocale(want);
    return off;
  }, []);
  useEffect(() => { document.documentElement.lang = loc; }, [loc]);
  return <Fragment key={loc}>{children}</Fragment>;
}
