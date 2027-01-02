"use client";

import Link from "next/link";
import { oldUnit, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Ic } from "@/components/Icons";

export const bookYear = (b: { year: number; about?: boolean }) => (b.about ? t("{n}년대", { n: Math.floor(b.year / 100) * 100 }) : t("{n}년", { n: b.year }));

/** 옛 요리책 레시피에만: 원문의 옛 계량 → 오늘의 양. 원문에 적힌 양만 보여 준다 */
export function OldMeasuresCard({ recipeId, className = "" }: { recipeId: number; className?: string }) {
  const q = useAsync(() => api.oldBooks.measures(recipeId), [recipeId]);
  const b = q.data?.book, ms = q.data?.measures ?? [];
  if (!b) return null;
  const units = [...new Set(ms.map((m) => m.unit))].map(oldUnit).filter((x) => !!x);
  return (
    <section aria-label={t("요리책 시간 여행")} className={`card mt-[22px] px-[18px] py-4 ${className}`}>
      <p className="flex items-center gap-2 text-[16px] font-semibold leading-[22px]"><Ic name="book" size={19} exact />{t("{year} 요리책에서 왔어요", { year: bookYear(b) })}</p>
      <p lang="und" className="mt-0.5 text-[14px] leading-5 text-muted">{b.title}{b.author ? `, ${b.author}` : ""}</p>
      {ms.length > 0 && (
        <details className="mt-1" open={ms.length <= 4}>
          <summary className="flex min-h-12 cursor-pointer items-center text-[15px] font-semibold">{t("옛 계량을 오늘의 양으로")}, {t("{n}가지", { n: ms.length })}</summary>
          <dl className="divide-y divide-line">
            {ms.map((m, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-3 py-2.5">
                <dt className="min-w-0">{m.what && <span className="block text-[14px] text-muted">{m.what}</span>}<span lang="und" className="text-[16px] italic">{m.old}</span></dt>
                <dd className="whitespace-nowrap text-[16px] font-semibold">{m.now}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[13px] text-muted">{units.map((u) => `${u.name} = ${u.now}`).join(", ")}</p>
          <p className="mt-1 text-[13px] text-muted">{t("원문에 적힌 양만 바꿨어요. 적혀 있지 않은 양은 만들지 않아요.")}</p>
        </details>
      )}
      <Link href={`/time-travel/${b.code}`} className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-[3px]">{t("이 책의 다른 레시피 보기")}</Link>
    </section>
  );
}
