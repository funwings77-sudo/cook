"use client";

import Link from "next/link";
import { t } from "@sotdam/shared";

/** 가입할 때 받는 확인: 만 14세 이상(「개인정보 보호법」 제22조의2) + 이용약관 · 개인정보처리방침 안내. */
export function AgeConsent({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mt-4 flex min-h-12 items-start justify-between gap-3 rounded-[18px] border border-line p-4">
      <span>
        <span className="block font-bold">{t("만 14세 이상이에요")}</span>
        <span className="block text-[13px] text-muted">{t("가입하면 이용약관과 개인정보처리방침에 동의하는 것으로 봐요.")}</span>
        <span className="mt-1 flex gap-4 text-[13px]">
          <Link href="/terms" target="_blank" className="underline">{t("이용약관")}</Link>
          <Link href="/privacy" target="_blank" className="underline">{t("개인정보처리방침")}</Link>
        </span>
      </span>
      <input type="checkbox" required checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-6 w-6 shrink-0" />
    </label>
  );
}
