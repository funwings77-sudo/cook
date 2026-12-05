"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { flavorLabel } from "@/lib/labels";
import { Screen, SectionTitle } from "@/components/ui";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/components/states";
import { FeedGrid } from "@/components/FeedGrid";
import { ArrowLeft } from "@/components/Icons";
import { SafetyNotice } from "@/components/v3ui";

export function DrinkClient({ slug }: { slug: string }) {
  const { user, ready } = useAuth();
  const adult = !!user?.adultVerified;
  const q = useAsync(() => api.drinks.pairings(slug), [slug, user?.id], ready);
  const d = q.data?.drink;
  const blocked = d?.alcoholic && !adult;
  return (
    <Screen>
      <Link href="/drinks" className="inline-flex min-h-12 items-center gap-2 font-bold"><ArrowLeft size={20} /> 음료</Link>
      {!ready || q.loading ? <><Skeleton className="mt-4 h-40" /><div className="mt-6"><CardGridSkeleton count={3} /></div></>
        : q.error ? (
          <div className="mt-4">{errorKind(q.error) === "adult"
            ? <EmptyState emoji="🔞" title="성인 확인이 필요해요" body="술 정보는 성인 확인을 한 사람에게만 보여요." />
            : errorKind(q.error) === "notfound" ? <EmptyState emoji="🍵" title="음료를 찾을 수 없어요" />
            : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        ) : blocked ? (
          <div className="mt-4"><EmptyState emoji="🔞" title="성인 확인이 필요해요" body="술 정보는 성인 확인을 한 사람에게만 보여요."
            action={<Link href={user ? "/me#adult" : `/login?next=/drinks/${encodeURIComponent(slug)}`} className="inline-flex min-h-12 items-center rounded-[28px] bg-inverse px-6 font-bold text-inverse-fg">{user ? "성인 확인하기" : "로그인하기"}</Link>} /></div>
        ) : d && q.data ? (
          <article className="mt-2">
            <p aria-hidden className="text-5xl">{d.alcoholic ? "🍶" : "🍵"}</p>
            <h1 className="mt-2 font-serif text-[28px] font-bold leading-tight">{d.name}</h1>
            <p className="mt-1 text-[15px] text-muted">{d.alcoholic ? (d.abvRange ? `도수 ${d.abvRange}` : "술") : "무알코올"}</p>
            <p className="mt-4 whitespace-pre-line text-[16px] leading-7">{d.description}</p>
            {d.flavors.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">{d.flavors.map((f) => <span key={f} className="rounded-[20px] bg-stone px-3 py-1.5 text-[14px] font-semibold">{flavorLabel[f]}</span>)}</div>
            )}
            {d.guideSlug && <Link href={`/guides/${encodeURIComponent(d.guideSlug)}`} className="mt-5 inline-flex min-h-12 items-center rounded-[28px] border border-line px-5 font-bold">📖 직접 빚는 법 보기</Link>}
            {d.alcoholic && <SafetyNotice className="mt-5" title="술은 적당히, 성인만">판매하려면 주류 제조면허가 필요해요. 집에서 증류는 하지 않아요.</SafetyNotice>}
            <SectionTitle>이 음료와 어울리는 레시피</SectionTitle>
            {q.data.recipes.length ? <FeedGrid items={q.data.recipes} /> : <EmptyState emoji="🍽️" title="아직 연결된 레시피가 없어요" />}
          </article>
        ) : null}
    </Screen>
  );
}
