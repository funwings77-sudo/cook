"use client";

import Link from "next/link";
import { GAME_LOCALES, putOk } from "@sotdam/shared/games";
import { getLocale, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";

/** 만들기 전에 연습하기: 놀이에 쓰는 요리일 때만 보인다(재료 넣기 · 순서 맞추기) */
export function Practice({ recipeId }: { recipeId: number }) {
  const q = useAsync(() => api.play.dishes(guestKey(), recipeId), [recipeId], GAME_LOCALES.includes(getLocale()), `play:dish:${recipeId}`), d = q.data?.[0];
  if (!d || !(putOk(d) || d.order)) return null;
  const cls = "flex min-h-[54px] items-center justify-center rounded-[17px] border border-line px-4 text-center text-[16px] font-semibold";
  return (
    <section aria-labelledby="practice" className="mt-6">
      <h2 id="practice" className="sd-text-section">{t("만들기 전에 연습하기")}</h2>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {putOk(d) && <Link href={`/play/g/put?dish=${d.code}`} className={cls}>{t("재료 넣어 보기")}</Link>}
        {d.order && <Link href={`/play/g/order?dish=${d.code}`} className={cls}>{t("순서 맞춰 보기")}</Link>}
      </div>
    </section>
  );
}
