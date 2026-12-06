"use client";

import type { ReactNode } from "react";
import { Sheet } from "./Sheet";
import { PrimaryButton } from "./ui";
import { t } from "@sotdam/shared";

/** 결과 카드(DESIGN §9): 제목 · 한 줄 요약 · 행동 버튼. 보조 면이라 색 대신 1px 선. */
export function ResultCard({ emoji, title, summary, children, actions, className = "" }: {
  emoji?: string; title: ReactNode; summary?: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string;
}) {
  return (
    <section className={`glass anim-fade rounded-[18px] p-5 shadow-soft ${className}`}>
      <div className="flex items-start gap-3">
        {emoji && <span aria-hidden className="text-3xl leading-none">{emoji}</span>}
        <div className="flex-1">
          <h2 className="font-serif text-[20px] font-bold leading-snug">{title}</h2>
          {summary && <p className="mt-1 text-[15px] text-muted">{summary}</p>}
        </div>
      </div>
      {children && <div className="mt-4">{children}</div>}
      {actions && <div className="mt-5 flex flex-col gap-2">{actions}</div>}
    </section>
  );
}

/**
 * 되돌릴 수 없는 일(결제·해지·게시) 전에 한 장으로 설명하는 확인 카드.
 * 확인 버튼 1개 + 취소. 시트로 띄운다.
 */
export function ConfirmCard({ open, title, points, confirmLabel, busy, error, onConfirm, onCancel, accent = true }: {
  open: boolean; title: string; points: ReactNode[]; confirmLabel: string; busy?: boolean; error?: string | null;
  onConfirm: () => void; onCancel: () => void; accent?: boolean;
}) {
  return (
    <Sheet open={open} onClose={onCancel} title={title}>
      <p className="text-[15px] font-bold">{t("이렇게 돼요")}</p>
      <ul className="glass mt-2 space-y-2 rounded-[18px] p-4 text-[15px]">
        {points.map((p, i) => <li key={i} className="flex gap-2"><span aria-hidden className="text-muted">·</span><span className="flex-1">{p}</span></li>)}
      </ul>
      {error && <p role="alert" className="mt-3 font-semibold">{error}</p>}
      <div className="mt-5 space-y-2">
        <PrimaryButton onClick={onConfirm} disabled={busy} accent={accent}>{busy ? t("처리하는 중…") : confirmLabel}</PrimaryButton>
        <button type="button" onClick={onCancel} className="min-h-12 w-full rounded-full font-bold text-muted">{t("취소")}</button>
      </div>
    </Sheet>
  );
}
