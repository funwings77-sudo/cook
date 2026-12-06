"use client";

import { useState } from "react";
import { LOCALES, getLocale, t, type AppLocale } from "@sotdam/shared";
import { changeLocale } from "@/lib/locale";

/** 화면 언어 고르기(나 → 이 기기 설정, /language). 언어 이름은 그 언어 글자로 보여 준다 */
export function LanguagePicker() {
  const [busy, setBusy] = useState<AppLocale | null>(null);
  const cur = getLocale();
  return (
    <div className="rounded-[18px] bg-stone p-5">
      <p className="font-bold" id="lang-title">{t("언어")} · Language</p>
      <p className="text-[14px] text-muted">{t("화면 글자를 이 언어로 보여 줘요. 레시피 본문은 원래 글 그대로예요.")}</p>
      <div role="radiogroup" aria-labelledby="lang-title" className="mt-3 grid grid-cols-2 gap-2">
        {LOCALES.map((l) => (
          <button key={l.code} type="button" role="radio" aria-checked={cur === l.code} lang={l.code} disabled={!!busy}
            onClick={async () => { setBusy(l.code); try { await changeLocale(l.code); } finally { setBusy(null); } }}
            className={`min-h-12 rounded-full px-3 text-[15px] font-semibold ${cur === l.code ? "bg-sage text-on-sage" : "bg-paper"}`}>
            {busy === l.code ? "…" : l.name}
          </button>
        ))}
      </div>
    </div>
  );
}
