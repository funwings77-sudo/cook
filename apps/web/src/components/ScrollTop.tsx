"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { t } from "@sotdam/shared";
import { isFocusMode } from "@/components/Nav";

/** 한 화면 넘게 내려가면 오른쪽 아래(하단 탭 위)에 '맨 위로' 버튼 */
export function ScrollTop() {
  const path = usePathname();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > window.innerHeight * 0.8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  // 요리 모드 · 결제 · AI 대화(아래 입력창) · 레시피 상세(아래 '요리 시작' 버튼)에서는 감춘다
  if (isFocusMode(path) || /^\/recipes\/[^/]+\/?$/.test(path ?? "") || path === "/ai") return null;
  const smooth = typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="in-col pointer-events-none fixed z-40 flex justify-end px-4"
      style={{ bottom: "calc(5.75rem + env(safe-area-inset-bottom))" }}>
      <button type="button" aria-label={t("맨 위로")} tabIndex={show ? 0 : -1} aria-hidden={!show}
        onClick={() => window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" })}
        className={`shadow-tab flex h-11 w-11 flex-col items-center justify-center rounded-full border border-line bg-glass text-fg transition-all duration-200 hover:text-sage ${show ? "pointer-events-auto translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 14l6-6 6 6" /></svg>
        <span className="-mt-0.5 text-[13px] font-bold leading-none tracking-[0.02em]">TOP</span>
      </button>
    </div>
  );
}
