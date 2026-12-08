"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ReportTarget } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Sheet } from "./Sheet";
import { PrimaryButton, inputCls } from "./ui";
import { ActionError, useAction } from "./v3ui";
import { t, tk } from "@sotdam/shared";

/** '기타' 이유(서버에는 자유 글로 한국어 원문을 보낸다 — 운영 콘솔이 한국어) */
const OTHER = tk("기타");
const REASONS = [tk("스팸·광고예요"), tk("부적절한 사진이나 말이에요"), tk("잘못되거나 위험한 정보예요"), tk("저작권을 침해해요"), OTHER];

/** 신고 버튼 + 이유 고르기 시트. 로그인하지 않았으면 로그인으로 보낸다. */
export function ReportButton({ targetType, targetId, label = t("신고"), className = "" }: { targetType: ReportTarget; targetId: number; label?: string; className?: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [extra, setExtra] = useState("");
  const [done, setDone] = useState(false);
  const act = useAction();
  const router = useRouter();
  const pathname = usePathname();

  async function send() {
    const text = reason === OTHER ? extra.trim() || OTHER : extra.trim() ? `${reason} — ${extra.trim()}` : reason;
    const ok = await act.run(async () => { await api.reports.create({ targetType, targetId, reason: text.slice(0, 500) }); return true; });
    if (ok) setDone(true);
  }

  return (
    <>
      <button type="button" onClick={() => { if (!user) { router.push(`/login?next=${encodeURIComponent(pathname ?? "/")}`); return; } setDone(false); act.clear(); setOpen(true); }}
        className={`min-h-12 px-2 text-[14px] font-semibold text-muted underline-offset-2 hover:underline ${className}`}>{label}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("신고하기")}>
        {done ? (
          <div className="space-y-4">
            <p className="text-[16px]">{t("신고를 받았어요. 운영팀이 확인하고 알림으로 알려 드릴게요.")}</p>
            <button type="button" onClick={() => setOpen(false)} className="min-h-12 w-full rounded-[18px] bg-stone font-bold">{t("닫기")}</button>
          </div>
        ) : !user ? (
          <p className="text-[16px]">{t("로그인하면 신고할 수 있어요.")}</p>
        ) : (
          <div className="space-y-3">
            <fieldset className="space-y-1">
              <legend className="mb-1 text-[15px] font-bold">{t("어떤 문제인가요?")}</legend>
              {REASONS.map((r) => (
                <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] px-2 hover:bg-stone">
                  <input type="radio" name="report-reason" checked={reason === r} onChange={() => setReason(r)} className="h-5 w-5" />
                  <span className="text-[15px]">{t(r)}</span>
                </label>
              ))}
            </fieldset>
            <label className="block">
              <span className="mb-1 block text-[15px] font-bold">{t("더 알려 줄 것(선택)")}</span>
              <input className={inputCls} value={extra} maxLength={300} onChange={(e) => setExtra(e.target.value)} />
            </label>
            <ActionError error={act.error} />
            <PrimaryButton onClick={send} disabled={act.busy} accent={false}>{act.busy ? t("보내는 중…") : t("신고 보내기")}</PrimaryButton>
          </div>
        )}
      </Sheet>
    </>
  );
}
