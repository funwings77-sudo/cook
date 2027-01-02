"use client";

import { useState } from "react";
import { LOCALES, getLocale, t, type AppLocale } from "@sotdam/shared";
import { changeLocale } from "@/lib/locale";

/** 화면 언어 고르기(나 → 이 기기 설정, /language). 언어 이름은 그 언어 글자로 보여 준다 */
export function LanguagePicker() {
  const [busy, setBusy] = useState<AppLocale | null>(null);
  const cur = getLocale();
  return (
    <div>
      <p className="mb-2.5 text-[17px] font-semibold leading-[25px] tracking-[-0.6px]" id="lang-title">{t("언어")}{getLocale() === "en" ? "" : ", Language"}</p>
      <div role="radiogroup" aria-labelledby="lang-title" className="flex flex-wrap gap-2">
        {LOCALES.map((l) => (
          <button key={l.code} type="button" role="radio" aria-checked={cur === l.code} lang={l.code} disabled={!!busy}
            onClick={async () => { setBusy(l.code); try { await changeLocale(l.code); } finally { setBusy(null); } }}
            className={`h-[42px] rounded-[14px] border px-[15px] text-[15px] ${cur === l.code ? "border-sage bg-sd-brand-weak" : "border-line bg-white"}`}>
            {busy === l.code ? "…" : l.name}
          </button>
        ))}
      </div>
      <p className="mx-0.5 mt-[9px] text-[14px] leading-[21px] text-muted">{t("화면 글자를 이 언어로 보여 줘요. 레시피 본문은 원래 글 그대로예요.")}</p>
    </div>
  );
}
