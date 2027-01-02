"use client";

import Link from "next/link";
import { CONTINENT_CODES, continentLabel, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { country, dateText } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { Cover } from "@/components/Cover";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { PrimaryButton, Screen, SectionTitle } from "@/components/ui";
import { Ic } from "@/components/Icons";
import { PageHead } from "@/components/v3ui";

/** 세계 한 솥 여권: 만들고 사진을 남긴 나라에만 도장이 찍힌다. 나만 본다 */
export function PassportClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.puzzles.passport(), [user?.id], ready && !!user);
  const p = q.data;
  return (
    <Screen>
      <PageHead title={t("세계 한 솥 여권")} back="/me" soft={t("요리로 떠나는")} strong={t("세계 한 솥 여권")} sub={t("요리를 끝내고 사진을 남기면 그 나라 도장이 찍혀요.")} />
      {!ready || (user && q.loading) ? <Skeleton className="mt-6 h-72" /> : !user ? <div className="mt-6"><LoginPrompt what={t("만든 나라마다 도장을 모을 수 있어요")} next="/me/passport" /></div>
        : q.error ? <div className="mt-6"><ErrorState error={q.error} onRetry={q.reload} /></div> : p && (
        <>
          <div className="mt-[22px] rounded-[22px] bg-sd-brand-weak px-5 py-[18px]">
            <p className="text-[15px] font-semibold leading-[22px]">{t("{total}개 나라 중 {n}개 나라를 요리했어요", { total: p.totalCountries, n: p.stamps.length })}</p>
            <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-[4px] bg-white"><div className="h-2 min-w-2.5 rounded-[4px] bg-sage" style={{ width: `${(p.stamps.length / Math.max(1, p.totalCountries)) * 100}%` }} /></div>
          </div>
          {p.stamps.length > 0 && (
            <ul aria-label={t("대륙별 도장")} className="mt-3 flex flex-wrap gap-2">
              {Object.entries(CONTINENT_CODES).map(([k, codes]) => {
                const n = p.stamps.filter((x) => codes.split(" ").includes(x.country)).length;
                return n > 0 && <li key={k} className="flex h-[30px] items-center rounded-[10px] bg-stone px-[11px] text-[14px] font-medium">{continentLabel[k as keyof typeof continentLabel]} {n}</li>;
              })}
            </ul>
          )}
          {p.stamps.length === 0 ? (
            <div className="mt-5"><EmptyState emoji="🛂" title={t("아직 도장이 없어요")} body={t("첫 나라를 골라 만들어 봐요.")} action={<PrimaryButton href="/search?mode=country">{t("나라 고르기")}</PrimaryButton>} /></div>
          ) : (
            <ul className="mt-[22px] grid grid-cols-3 gap-x-2 gap-y-5">
              {p.stamps.map((s) => (
                <li key={s.country}>
                  <Link href={`/recipes/${s.recipeSlug}`} className="sd-press flex flex-col items-center text-center">
                    <span className="rounded-full border-2 border-dashed border-[#f7be2b] p-1"><span className="block h-20 w-20 overflow-hidden rounded-full"><Cover src={s.photoUrl ?? undefined} alt={t("내가 만든 {title}", { title: s.recipeTitle })} /></span></span>
                    <span className="mt-2 block w-full">
                      <span className="block text-[14px] font-semibold leading-5">{country(s.country)}</span>
                      <span className="line-clamp-2 text-[13px] leading-[18px] text-muted">{s.recipeTitle}{s.dishes > 1 ? `, ${t("요리 {n}가지", { n: s.dishes })}` : ""}</span>
                      <span className="block text-[13px] leading-[18px] text-muted">{dateText(s.firstAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {p.waiting.length > 0 && (
            <section>
              <SectionTitle>{t("사진만 있으면 도장이 찍혀요")}</SectionTitle>
              <p className="text-[15px] text-muted">{t("만들었지만 사진이 없는 나라예요. 다음에 만들 때 사진을 남겨 봐요.")}</p>
              <ul className="mt-4 grid grid-cols-3 gap-x-2 gap-y-5">{p.waiting.map((c) => <li key={c} className="flex flex-col items-center gap-2 text-center text-[14px] font-semibold text-muted"><span aria-hidden className="flex h-[92px] w-[92px] items-center justify-center rounded-full border-2 border-dashed border-[#cfcbc2] text-[#a19d94]"><Ic name="stamp" size={25} exact /></span>{country(c)}</li>)}</ul>
            </section>
          )}
          <PrimaryButton href="/map" className="mt-[22px] w-full">{t("지도에서 보기")}</PrimaryButton>
        </>
      )}
    </Screen>
  );
}
