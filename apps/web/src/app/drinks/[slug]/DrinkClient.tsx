"use client";

import Link from "next/link";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { flavorLabel } from "@/lib/labels";
import { Screen, SectionTitle } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { SafetyNotice } from "@/components/v3ui";
import { TopBar } from "@/components/TopBar";
import { Glyph, Ic } from "@/components/Icons";
import { drinkIcon } from "../drinkIcon";

export function DrinkClient({ slug }: { slug: string }) {
  const { user, ready } = useAuth();
  const adult = !!user?.adultVerified;
  const q = useAsync(() => api.drinks.pairings(slug), [slug, user?.id], ready);
  const d = q.data?.drink;
  const blocked = d?.alcoholic && !adult;
  return (
    <Screen>
      <TopBar title={t("음료")} backHref="/drinks" />
      {!ready || q.loading ? <><Skeleton className="mt-4 h-40" /><div className="mt-6"><CardGridSkeleton count={3} /></div></>
        : q.error ? (
          <div className="mt-4">{errorKind(q.error) === "adult"
            ? <EmptyState emoji="🔞" title={t("성인 확인이 필요해요")} body={t("술 정보는 성인 확인을 한 사람에게만 보여요.")} />
            : errorKind(q.error) === "notfound" ? <EmptyState emoji="🍵" title={t("음료를 찾을 수 없어요")} />
            : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        ) : blocked ? (
          <div className="mt-4"><EmptyState emoji="🔞" title={t("성인 확인이 필요해요")} body={t("술 정보는 성인 확인을 한 사람에게만 보여요.")}
            action={<Link href={user ? "/me#adult" : `/login?next=/drinks/${encodeURIComponent(slug)}`} className="inline-flex min-h-[54px] items-center rounded-[17px] bg-sage px-6 text-[16px] font-semibold text-on-sage">{user ? t("성인 확인하기") : t("로그인하기")}</Link>} /></div>
        ) : d && q.data ? (
          <article className="mt-2">
            <p aria-hidden className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-sd-brand-weak"><Ic name={drinkIcon(d)} size={28} exact /></p>
            <h1 className="mt-4 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{d.name}</h1>
            <p className="mt-1 text-[15px] text-muted">{d.alcoholic ? (d.abvRange ? t("도수 {abv}", { abv: d.abvRange }) : t("술")) : t("무알코올")}</p>
            <p className="mt-4 whitespace-pre-line text-[16px] leading-[25px]">{d.description}</p>
            {d.flavors.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">{d.flavors.map((f) => <span key={f} className="flex h-[30px] items-center rounded-[10px] bg-stone px-[11px] text-[14px] font-medium">{flavorLabel[f]}</span>)}</div>
            )}
            {d.guideSlug && <Link href={`/guides/${encodeURIComponent(d.guideSlug)}`} className="mt-5 flex min-h-[54px] items-center justify-center rounded-[17px] border border-line px-5 text-[16px] font-semibold"><Glyph e="📖" size={17} className="mr-1.5" />{t("직접 빚는 법 보기")}</Link>}
            {d.alcoholic && <SafetyNotice className="mt-5" title={t("술은 적당히, 성인만")}>{t("판매하려면 주류 제조면허가 필요해요. 집에서 증류는 하지 않아요.")}</SafetyNotice>}
            <SectionTitle>{t("이 음료와 어울리는 레시피")}</SectionTitle>
            {q.data.recipes.length ? <FeedGrid items={q.data.recipes} /> : <EmptyState emoji="🍽️" title={t("아직 연결된 레시피가 없어요")} />}
          </article>
        ) : null}
    </Screen>
  );
}
