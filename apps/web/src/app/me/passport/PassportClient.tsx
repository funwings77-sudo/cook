"use client";

import Link from "next/link";
import { CONTINENT_CODES, continentLabel, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { country, dateText, flag } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { Cover } from "@/components/Cover";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { PrimaryButton, Screen, SectionTitle } from "@/components/ui";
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
          <p className="card mt-5 p-5 text-[18px] font-bold">{t("{total}개 나라 중 {n}개 나라를 요리했어요", { total: p.totalCountries, n: p.stamps.length })}</p>
          {p.stamps.length > 0 && (
            <ul aria-label={t("대륙별 도장")} className="mt-3 flex flex-wrap gap-2">
              {Object.entries(CONTINENT_CODES).map(([k, codes]) => {
                const n = p.stamps.filter((x) => codes.split(" ").includes(x.country)).length;
                return n > 0 && <li key={k} className="accent-soft rounded-full px-3 py-1 text-[14px] font-bold">{continentLabel[k as keyof typeof continentLabel]} {n}</li>;
              })}
            </ul>
          )}
          {p.stamps.length === 0 ? (
            <div className="mt-5"><EmptyState emoji="🛂" title={t("아직 도장이 없어요")} body={t("첫 나라를 골라 만들어 봐요.")} action={<PrimaryButton href="/search?mode=country">{t("나라 고르기")}</PrimaryButton>} /></div>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-3">
              {p.stamps.map((s) => (
                <li key={s.country}>
                  <Link href={`/recipes/${s.recipeSlug}`} className="sd-press card block overflow-hidden">
                    <span className="block aspect-square"><Cover src={s.photoUrl ?? undefined} alt={t("내가 만든 {title}", { title: s.recipeTitle })} /></span>
                    <span className="block p-3">
                      <span className="block text-[17px] font-extrabold"><span aria-hidden>{flag(s.country)}</span> {country(s.country)}</span>
                      <span className="block truncate text-[14px] text-muted">{s.recipeTitle}{s.dishes > 1 ? ` · ${t("요리 {n}가지", { n: s.dishes })}` : ""}</span>
                      <span className="block text-[13px] text-muted">{dateText(s.firstAt)}</span>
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
              <ul className="mt-3 flex flex-wrap gap-2">{p.waiting.map((c) => <li key={c} className="rounded-full border border-dashed border-line px-3 py-1.5 text-[15px] font-semibold"><span aria-hidden>{flag(c)}</span> {country(c)}</li>)}</ul>
            </section>
          )}
        </>
      )}
    </Screen>
  );
}
