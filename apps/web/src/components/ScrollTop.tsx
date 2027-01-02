"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { t } from "@sotdam/shared";
import { isFocusMode } from "@/components/Nav";
import { ChevronUp } from "@/components/Icons";

/** 한 화면 넘게 내려가면 가운데 아래(하단 탭 · 레시피 상세의 요리 시작 막대 위)에 '맨 위로' 버튼 */
export function ScrollTop() {
  const path = usePathname();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > window.innerHeight * 0.8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  // 요리 모드 · 결제 · AI 대화(아래 입력창) 에서는 감춘다
  if (isFocusMode(path) || path === "/ai") return null;
  const smooth = typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="in-col pointer-events-none fixed z-40 flex justify-center px-5"
      style={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom))" }}>
      <button type="button" aria-label={t("맨 위로")} tabIndex={show ? 0 : -1} aria-hidden={!show}
        onClick={() => window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" })}
        className={`shadow-s1 flex h-11 items-center justify-center gap-1.5 rounded-[14px] border border-line bg-white px-[18px] text-[14px] font-semibold text-fg transition-all duration-200 ${show ? "pointer-events-auto translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <ChevronUp size={18} /> {t("맨 위로")}
      </button>
    </div>
  );
}
