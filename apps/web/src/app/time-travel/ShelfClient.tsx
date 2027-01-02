"use client";

import Link from "next/link";
import { t, oldBookNote, type OldBook, type OldShelf } from "@sotdam/shared";
import { api } from "@/lib/api";
import { country } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { Cover } from "@/components/Cover";
import { bookYear } from "@/components/OldMeasuresCard";
import { ErrorState, Skeleton } from "@/components/states";
import { PrimaryButton, Screen, SecondaryButton, SectionTitle } from "@/components/ui";
import { PageHead } from "@/components/v3ui";

/** 요리책 시간 여행: 오늘의 옛 레시피 하나 → 연도순 책장 */
export function ShelfClient({ initial }: { initial?: OldShelf }) {
  const q = useAsync(() => api.oldBooks.shelf(), [], true, "old-books", initial);
  const d = q.data, now = new Date().getFullYear();
  const eras = d ? [...new Set(d.books.map((b) => Math.floor(b.year / 50) * 50))] : [];
  return (
    <Screen>
      <PageHead title={t("요리책 시간 여행")} back="/me" soft={t("옛날 부엌으로 떠나는")} strong={t("요리책 시간 여행")} sub={t("저작권이 끝난 옛 요리책의 레시피예요. 낯선 옛 계량은 오늘의 양으로 풀었어요.")} />
      {q.error && !d ? <div className="mt-6"><ErrorState error={q.error} onRetry={q.reload} /></div> : !d ? <Skeleton className="mt-6 h-96" /> : (
        <>
          {d.today && (
            <section aria-label={t("오늘의 옛 레시피")} className="mt-[22px] overflow-hidden rounded-[24px] bg-sd-brand-weak">
              <Link href={`/recipes/${d.today.recipe.slug}`} className="sd-press block">
                <span className="block aspect-[4/3]"><Cover src={d.today.recipe.coverUrl} alt="" category={d.today.recipe.category} dish={d.today.recipe} eager /></span>
                <span className="block px-5 pt-[18px]">
                  <span className="block text-[14px] leading-5 text-muted">{t("오늘의 옛 레시피")}, {d.today.book.about ? bookYear(d.today.book) : t("{n}년 전", { n: now - d.today.book.year })}</span>
                  <span className="mt-1 block text-[19px] font-semibold leading-7 tracking-[-0.6px]">{d.today.recipe.title}</span>
                </span>
              </Link>
              <dl className="mt-3.5 px-5 pb-[9px]">
                {d.today.measures.map((m, i) => <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-3 border-t border-[#efe2b8] py-[11px] text-[15px] leading-[21px]"><dt lang="und" className="text-muted">{m.what ? `${m.what}: ` : ""}{m.old}</dt><dd className="whitespace-nowrap font-semibold">{m.now}</dd></div>)}
              </dl>
            </section>
          )}
          <p className="mt-[22px] text-[16px] font-semibold">{t("책 {b}권, 레시피 {n}개", { b: d.books.length, n: d.total.toLocaleString() })}</p>
          {eras.map((e) => (
            <section key={e}>
              <SectionTitle>{t("{a}년 ~ {b}년", { a: e, b: e + 49 })}</SectionTitle>
              <ul>{d.books.filter((b) => Math.floor(b.year / 50) * 50 === e).map((b) => <li key={b.code}><BookRow b={b} /></li>)}</ul>
            </section>
          ))}
          <p className="mt-6 text-[13px] leading-relaxed text-muted">{t("저작권 보호 기간이 끝난 책만 실었어요. 책과 자료의 출처는 레시피마다 적혀 있어요.")}</p>
          <div className="mt-[22px] flex gap-2">
            <PrimaryButton href="/map?old=1" className="flex-1">{t("지도에서 보기")}</PrimaryButton>
            <SecondaryButton href="/credits" className="flex-1">{t("레시피 출처")}</SecondaryButton>
          </div>
        </>
      )}
    </Screen>
  );
}

function BookRow({ b }: { b: OldBook }) {
  return (
    <Link href={`/time-travel/${b.code}`} className="sd-press flex items-center gap-3.5 border-b border-line py-3">
      <span aria-hidden className="grid h-[70px] w-[58px] shrink-0 place-items-center rounded-l-[5px] rounded-r-[12px] border-l-[5px] border-[#f7be2b] bg-sd-brand-weak text-center text-[15px] font-semibold">{b.about ? <span className="text-[12px] tracking-[-0.5px]">{bookYear(b)}</span> : b.year}</span>
      <span className="min-w-0 flex-1">
        <b lang="und" className="line-clamp-2 text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{b.title}</b>
        <span className="block text-[14px] leading-5 text-muted">{country(b.country)}{b.author ? `, ${b.author}` : ""}</span>
        {oldBookNote[b.code] && <span className="block text-[14px] leading-5">{oldBookNote[b.code]}</span>}
        <span className="block text-[14px] leading-5 text-muted">{t("레시피 {n}개", { n: b.count.toLocaleString() })}{b.original ? `, ${t("원문 그대로")}` : ""}</span>
      </span>
    </Link>
  );
}
