"use client";

import { useState } from "react";
import { oldBookNote, oldUnit, t, type OldBook, type Page, type RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { country } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { FeedGrid } from "@/components/FeedGrid";
import { bookYear } from "@/components/OldMeasuresCard";
import { CardGridSkeleton, ErrorState } from "@/components/states";
import { Screen, SecondaryButton, SectionTitle } from "@/components/ui";
import { PageHead } from "@/components/v3ui";

/** 옛 요리책 한 권: 어떤 책인지 · 이 책의 단위 · 레시피 */
export function BookClient({ code, initial }: { code: string; initial?: { book: OldBook; recipes: Page<RecipeCard> } }) {
  const q = useAsync(() => api.oldBooks.book(code), [code], true, `old-book:${code}`, initial);
  const [more, setMore] = useState<RecipeCard[]>([]), [page, setPage] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null);
  const b = q.data?.book, items = [...(q.data?.recipes.items ?? []), ...more];
  const units = (b?.units ?? []).map(oldUnit).filter((u) => !!u);
  async function next() {
    setBusy(true); setErr(null);
    try { const p = await api.oldBooks.book(code, page + 1); setMore((m) => [...m, ...p.recipes.items]); setPage(page + 1); } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  return (
    <Screen>
      <PageHead title={t("요리책 시간 여행")} back="/time-travel" soft={b ? bookYear(b) : undefined} strong={b ? <span lang="und">{b.title}</span> : t("요리책 시간 여행")} sub={b ? `${country(b.country)}${b.author ? `, ${b.author}` : ""}` : undefined} />
      {q.error && !b ? <div className="mt-6"><ErrorState error={q.error} onRetry={q.reload} /></div> : !b ? <div className="mt-6"><CardGridSkeleton count={4} /></div> : (
        <>
          {oldBookNote[b.code] && <p className="mt-4 text-[16px] leading-[25px]">{oldBookNote[b.code]}</p>}
          {b.original && <p className="mt-4 rounded-[20px] bg-sd-brand-weak px-[18px] py-4 text-[15px] leading-[23px]">{t("아직 번역하지 않은 원문 레시피예요. 옛 계량은 오늘의 양으로 볼 수 있어요.")}</p>}
          {units.length > 0 && (<><SectionTitle>{t("이 책에 나오는 단위")}</SectionTitle>
            <dl className="card divide-y divide-line px-5">{units.map((u) => <div key={u.name} className="flex items-baseline justify-between gap-3 py-3 text-[16px]"><dt>{u.name}</dt><dd className="text-right font-semibold">{u.now}</dd></div>)}</dl></>)}
          <SectionTitle>{t("레시피 {n}개", { n: b.count.toLocaleString() })}</SectionTitle>
          <FeedGrid items={items} layout="list" />
          {!!err && <ErrorState compact error={err} onRetry={() => void next()} />}
          {items.length < (q.data?.recipes.total ?? 0) && !err && <div className="mt-4"><SecondaryButton disabled={busy} onClick={() => void next()} className="w-full">{busy ? t("불러오는 중") : t("더 보기")}</SecondaryButton></div>}
        </>
      )}
    </Screen>
  );
}
