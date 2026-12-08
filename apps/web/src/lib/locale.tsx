"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getLocale, isAppLocale, onLocaleChange, pickLocale, setLocale, t, type AppLocale } from "@sotdam/shared";
import { brandName, LOCALE_COOKIE, TITLE_SEP, writeLocaleCookie } from "./localeShared";

const KEY = LOCALE_COOKIE; // localStorage 열쇠도 쿠키와 같은 이름

/** 고른 언어를 이 기기(localStorage)와 쿠키(서버가 제목·lang 을 그릴 때 읽는다)에 저장하고 바꾼다(화면 전체가 다시 그려진다) */
export async function changeLocale(l: AppLocale) {
  try { localStorage.setItem(KEY, l); } catch { /* 저장소 없음 */ }
  writeLocaleCookie(l);
  await setLocale(l);
}

/**
 * 한국어 탭 제목("레시피 검색 | 솥담")을 지금 언어로 바로 바꿔 둔다(router.refresh 로 서버 제목이 올 때까지의 임시).
 * 열쇠가 한국어 원문이라 한국어 → 다른 언어일 때만 바꿀 수 있다. 다른 언어끼리는 서버가 새로 그려 준다.
 */
function retitleFromKorean(prev: AppLocale) {
  if (prev !== "ko" || typeof document === "undefined") return;
  const title = document.title;
  const brand = brandName(getLocale());
  const ko = brandName("ko");
  const at = title.lastIndexOf(TITLE_SEP);
  if (at >= 0 && title.slice(at + TITLE_SEP.length) === ko) {
    document.title = `${t(title.slice(0, at))}${TITLE_SEP}${brand}`;
  } else if (title.startsWith(`${ko} — `)) {
    document.title = `${brand} — ${t(title.slice(ko.length + 3))}`;
  } else if (title === ko) {
    document.title = brand;
  }
}

/**
 * 화면 언어 문지기: 저장한 언어(없으면 브라우저 언어)를 불러오고, 언어가 바뀌면 아래를 통째로 다시 그린다(key).
 * 서버 본문은 늘 한국어로 그리고(t()는 브라우저 전용 상태), 다른 언어면 화면에 붙은 뒤 바꾼다.
 * 탭 제목·<html lang> 은 서버가 쿠키(없으면 Accept-Language)로 정한 언어로 그린다 — 언어를 바꾸면
 * 쿠키를 고친 뒤 router.refresh()로 지금 화면의 제목·메타데이터를 새 언어로 다시 받는다.
 */
export function LocaleGate({ children }: { children: React.ReactNode }) {
  const [loc, setLoc] = useState<AppLocale>("ko");
  const router = useRouter();
  useEffect(() => {
    // 서버가 그린 언어(<html lang>) — 저장한 언어와 다르면 메타데이터를 다시 받아야 한다
    let served = document.documentElement.lang;
    let prev: AppLocale = getLocale();
    const off = onLocaleChange((l) => {
      setLoc(l);
      document.documentElement.lang = l;
      if (l !== prev) {
        retitleFromKorean(prev);
        if (l !== served) {
          served = l;
          router.refresh();
        }
      }
      prev = l;
    });
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* 저장소 없음 */ }
    const want = isAppLocale(saved) ? saved : pickLocale(typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language]);
    // 예전 사용자(localStorage 만 있고 쿠키 없음)나 첫 방문도 다음 요청부터 서버가 알게 쿠키를 적는다
    writeLocaleCookie(want);
    if (want !== "ko") void setLocale(want);
    else if (served !== "ko") {
      // 서버는 다른 언어(Accept-Language)로 그렸는데 저장한 언어는 한국어
      document.documentElement.lang = "ko";
      served = "ko";
      router.refresh();
    }
    return off;
  }, [router]);
  return <Fragment key={loc}>{children}</Fragment>;
}
