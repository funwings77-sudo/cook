"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { MoreLink, Screen, SectionTitle } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { Ic } from "@/components/Icons";
import { drinkIcon } from "@/app/drinks/drinkIcon";
import { GuideRow } from "@/app/guides/GuideRow";
import { PageHead } from "@/components/v3ui";
import { useAuth } from "@/lib/auth";
import { ingredientIcon, ingredientName, solarTermText, t } from "@sotdam/shared";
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
      <div className="mt-[22px] flex flex-wrap gap-2" role="group" aria-label={t("달 고르기")}>
        {MONTHS.map((m) => (
          <button key={m} type="button" onClick={() => setMonth(m)} aria-pressed={month === m}
            className={`h-[42px] shrink-0 rounded-[14px] border px-3.5 text-[15px] ${month === m ? "border-sd-stroke-brand bg-sd-brand-weak font-semibold" : "border-line bg-white"}`}>{t("{m}월", { m })}</button>
        ))}
      </div>

      {q.loading || !ready ? <div className="mt-6 space-y-4"><Skeleton className="h-36" /><CardGridSkeleton count={3} /></div>
        : q.error ? <div className="mt-6"><ErrorState error={q.error} onRetry={q.reload} /></div>
        : !f ? null : (
          <>
            <SectionTitle>{t("이달의 절기")}</SectionTitle>
            {!f.solarTerms.length ? <p className="text-muted">{t("이달의 절기 정보가 아직 없어요.")}</p> : (
              <div className="grid gap-2">
                {f.solarTerms.map((term) => (
                  <article key={term.name} className="rounded-[22px] border border-line p-[18px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-[18px] font-semibold leading-[26px] tracking-[-0.5px]">{solarTermText(term).name}{term.hanja && <span className="ml-2 text-[14px] font-medium text-muted">{term.hanja}</span>}</h3>
                      <p className="shrink-0 text-[14px] text-muted">{dateText(term.date)}</p>
                    </div>
                    <p className="mt-1 text-[15px] leading-[23px] text-muted">{solarTermText(term).description}</p>
                    {term.foods.length > 0 && <p className="mt-2.5 text-[15px] leading-[22px]">{t("이때 먹던 음식")}, {solarTermText(term).foods.join(", ")}</p>}
                  </article>
                ))}
              </div>
            )}

            <SectionTitle>{t("제철 재료")}</SectionTitle>
            {!f.ingredients.length ? <p className="text-muted">{t("이달의 제철 재료를 준비하고 있어요.")}</p> : (
              <div className="grid grid-cols-4 gap-2">
                {f.ingredients.map((i) => (
                  <Link key={i.slug} href={`/ingredients/${encodeURIComponent(i.slug)}`} className="sd-press flex min-h-[82px] min-w-0 flex-col items-center justify-center gap-2 rounded-[20px] bg-stone px-1 py-3 text-center text-[14px] font-semibold leading-[19px] [overflow-wrap:anywhere]"><Ic name={ingredientIcon(i.name)} size={23} exact />{ingredientName(i)}</Link>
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
                <SectionTitle action={<MoreLink href="/drinks">{t("음료 모두 보기")}</MoreLink>}>{t("절기·명절 음료")}</SectionTitle>
                <ul className="grid gap-2">
                  {f.drinks.filter((d) => !d.alcoholic || adult).map((d) => (
                    <li key={d.name} className="flex items-center gap-[13px] rounded-[20px] border border-line py-2.5 pl-2.5 pr-3.5">
                      <span aria-hidden className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-[17px] bg-stone"><Ic name={drinkIcon(d)} size={22} exact /></span>
                      <div className="min-w-0 flex-1">
                      <h3 className="text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{d.name}</h3>
                      <p className="text-[14px] leading-5 text-muted">{d.occasion}, {d.alcoholic ? t("술") : t("무알코올")}</p>
                      <p className="text-[14px] leading-5 text-muted">{d.description}</p>
                      {d.guideSlug && <Link href={`/guides/${encodeURIComponent(d.guideSlug)}`} className="inline-flex min-h-11 items-center text-[14px] font-semibold underline">{t("만드는 법 보기")}</Link>}
                      </div>
                    </li>
                  ))}
                </ul>
                {!adult && <p className="mt-2 text-[14px] text-muted">{t("술은 성인 확인을 한 사람에게만 보여요.")}</p>}
              </>
            )}

            {f.guides.length > 0 && (
              <>
                <SectionTitle action={<MoreLink href="/guides">{t("가이드 모두 보기")}</MoreLink>}>{t("손질·보관 가이드")}</SectionTitle>
                <div className="grid gap-2">{f.guides.map((g) => <GuideRow key={g.slug} g={g} />)}</div>
              </>
            )}
          </>
        )}
    </Screen>
  );
}
