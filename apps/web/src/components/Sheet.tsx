"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef } from "react";
import { XIcon } from "./Icons";
import { t } from "@sotdam/shared";

/** 아래에서 올라오는 시트. 배경을 누르거나 Esc로 닫는다. */
export function Sheet({ open, onClose, title, children, dark }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; dark?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || typeof document === "undefined") return null;
  // body 바로 아래에 그린다: 카드 안에서 열면 화면 아래 고정 막대가 창을 가린다
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={t("닫기")} onClick={onClose} className="anim-fade absolute inset-0 bg-[var(--sd-color-bg-overlay)]" />
      <div ref={ref} tabIndex={-1}
        className={`anim-sheet relative max-h-[88vh] w-full max-w-[var(--app-w)] overflow-y-auto rounded-t-[28px] border-t border-line p-6 pb-10 shadow-2xl outline-none ${dark ? "bg-cook-card text-cook-text" : "bg-paper text-fg"}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="screen-title">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t("닫기")} className={`-mr-2 -mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${dark ? "bg-cook-line" : "glass"}`}><XIcon /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
