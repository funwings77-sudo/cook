"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { Screen, SectionTitle } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { GuideCardView } from "@/components/GuideCardView";
import { PageHead } from "@/components/v3ui";
import { useAuth } from "@/lib/auth";
import { ingredientName, solarTermText, t } from "@sotdam/shared";
import { GuideList } from "@/app/recipes/[slug]/RecipeV4";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function SeasonalClient() {
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const { user, ready } = useAuth();
  // 절기 음료 중 술은 성인 인증 사용자에게만 내려온다 — 로그인 정보가 준비된 뒤 받는다.
  const q = useAsync(() => api.seasonal.get(month), [month, user?.id], ready);
  const adult = !!user?.adultVerified;
  const f = q.data;
  return (
    <Screen>
      <PageHead title={t("제철")} soft={t("{m}월에 맛있는", { m: month })} strong={t("제철 음식과 재료")} sub={t("절기에 맞춰 먹던 음식과 지금 맛있는 재료를 모았어요.")} />
      <div className="no-scrollbar -mx-[18px] mt-5 flex gap-2 overflow-x-auto px-[18px]" role="group" aria-label={t("달 고르기")}>
        {MONTHS.map((m) => (
          <button key={m} type="button" onClick={() => setMonth(m)} aria-pressed={month === m}
            className={`min-h-12 min-w-12 shrink-0 rounded-full px-3 text-[15px] font-semibold ${month === m ? "bg-sage text-on-sage" : "bg-stone"}`}>{t("{m}월", { m })}</button>
        ))}
      </div>

      {q.loading || !ready ? <div className="mt-6 space-y-4"><Skeleton className="h-36" /><CardGridSkeleton count={3} /></div>
        : q.error ? <div className="mt-6"><ErrorState error={q.error} onRetry={q.reload} /></div>
        : !f ? null : (
          <>
            <SectionTitle>{t("이달의 절기")}</SectionTitle>
            {!f.solarTerms.length ? <p className="text-muted">{t("이달의 절기 정보가 아직 없어요.")}</p> : (
              <div className="grid gap-3">
                {f.solarTerms.map((term) => (
                  <article key={term.name} className="rounded-[18px] glass p-5">
                    <p className="text-[13px] font-semibold text-muted">{dateText(term.date)}</p>
                    <h3 className="font-serif text-[22px] font-bold">{solarTermText(term).name}{term.hanja && <span className="ml-2 text-[15px] font-normal text-muted">{term.hanja}</span>}</h3>
                    <p className="mt-2 text-[15px]">{solarTermText(term).description}</p>
                    {term.foods.length > 0 && <p className="mt-3 text-[14px] text-muted">{t("이때 먹던 음식")} · {solarTermText(term).foods.join(", ")}</p>}
                  </article>
                ))}
              </div>
            )}

            <SectionTitle>{t("제철 재료")}</SectionTitle>
            {!f.ingredients.length ? <p className="text-muted">{t("이달의 제철 재료를 준비하고 있어요.")}</p> : (
              <div className="flex flex-wrap gap-2">
                {f.ingredients.map((i) => (
                  <Link key={i.slug} href={`/ingredients/${encodeURIComponent(i.slug)}`} className="inline-flex min-h-12 items-center rounded-full glass px-4 text-[15px] font-semibold">{ingredientName(i)}</Link>
                ))}
              </div>
            )}

            {!!f.monthFoods?.length && (
              <>
                <SectionTitle>{t("농진청 이달의 식재료")}</SectionTitle>
                <p className="-mt-1 text-[14px] text-muted">{t("고르는 법과 손질·보관법을 눌러서 볼 수 있어요.")}</p>
                <GuideList guides={f.monthFoods} source={f.monthSource} />
              </>
            )}

            {!!f.monthRecipes?.length && (
              <>
                <SectionTitle>{t("농진청 이달의 레시피")}</SectionTitle>
                <FeedGrid items={f.monthRecipes} />
              </>
            )}

            <SectionTitle>{t("제철 레시피")}</SectionTitle>
            {!f.recipes.length ? <EmptyState emoji="🌿" title={t("이달의 레시피를 준비하고 있어요")} /> : <FeedGrid items={f.recipes} />}

            {f.drinks && f.drinks.filter((d) => !d.alcoholic || adult).length > 0 && (
              <>
                <SectionTitle action={<Link href="/drinks" className="min-h-12 px-2 text-[14px] font-semibold text-muted">{t("음료 모두 보기")}</Link>}>{t("절기·명절 음료")}</SectionTitle>
                <ul className="grid gap-3">
                  {f.drinks.filter((d) => !d.alcoholic || adult).map((d) => (
                    <li key={d.name} className="rounded-[18px] glass p-5">
                      <p className="text-[13px] font-semibold text-muted">{d.occasion} · {d.alcoholic ? t("술") : t("무알코올")}</p>
                      <h3 className="mt-0.5 font-serif text-[20px] font-bold">{d.name}</h3>
                      <p className="mt-1 text-[15px]">{d.description}</p>
                      {d.guideSlug && <Link href={`/guides/${encodeURIComponent(d.guideSlug)}`} className="mt-2 inline-flex min-h-12 items-center text-[14px] font-semibold underline">{t("만드는 법 보기")}</Link>}
                    </li>
                  ))}
                </ul>
                {!adult && <p className="mt-2 text-[13px] text-muted">{t("술은 성인 확인을 한 사람에게만 보여요.")}</p>}
              </>
            )}

            {f.guides.length > 0 && (
              <>
                <SectionTitle action={<Link href="/guides" className="min-h-12 px-2 text-[14px] font-semibold text-muted">{t("가이드 모두 보기")}</Link>}>{t("손질·보관 가이드")}</SectionTitle>
                <div className="grid gap-3">{f.guides.map((g) => <GuideCardView key={g.slug} g={g} />)}</div>
              </>
            )}
          </>
        )}
    </Screen>
  );
}
