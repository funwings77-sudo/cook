"use client";

import Link from "next/link";
import type { FlavorTag, RecipeDetail } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { flavorLabel } from "@/lib/labels";
import { Cover } from "@/components/Cover";
import { Skeleton } from "@/components/states";

/** 맛 태그(재료로 자동 판정) */
export function FlavorChips({ flavors, className = "" }: { flavors?: FlavorTag[]; className?: string }) {
  if (!flavors?.length) return null;
  return (
    <p className={`flex flex-wrap items-center gap-1.5 text-[13px] ${className}`} aria-label="맛">
      <span className="font-semibold text-muted">맛</span>
      {flavors.map((f) => <span key={f} className="rounded-[20px] border border-line px-2 font-semibold leading-5">{flavorLabel[f]}</span>)}
    </p>
  );
}

/** 이 레시피에 쓰는 도구 + 마켓에서 파는 맞는 주방용품 */
export function RecipeToolsPanel({ recipe }: { recipe: RecipeDetail }) {
  const q = useAsync(() => api.recipes.tools(recipe.id), [recipe.id]);
  if (q.loading) return <div className="mt-8 lg:col-start-1"><Skeleton className="h-28" /></div>;
  if (q.error || !q.data || (!q.data.tools.length && !q.data.products.length)) return null;
  const { tools, products } = q.data;
  return (
    <section className="mt-8 lg:col-start-1" aria-labelledby="tools-title">
      <h2 id="tools-title" className="text-lg font-extrabold">필요한 도구</h2>
      {tools.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {tools.map((t) => <li key={t} className="rounded-[20px] bg-stone px-3 py-1.5 text-[15px] font-semibold">{t}</li>)}
        </ul>
      )}
      {products.length > 0 && (
        <>
          <p className="mt-4 text-[14px] font-bold text-muted">마켓에서 파는 도구</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {products.map((p) => (
              <li key={p.id}>
                <Link href={`/shop/${p.id}`} className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line p-2">
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[10px]"><Cover src={p.imageUrl} alt="" iconSize={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{p.title}</span>
                    <span className="block text-[13px] text-muted">{p.seller.displayName}</span>
                  </span>
                  <span className="text-[14px] font-bold">{won(p.priceKrw)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** 어울리는 음료(미성년·비로그인은 서버가 무알코올만 내려 줌) */
export function PairingsPanel({ recipe }: { recipe: RecipeDetail }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.recipes.pairings(recipe.id), [recipe.id, user?.id], ready);
  if (q.loading || !ready) return <div className="mt-8 lg:col-start-1"><Skeleton className="h-32" /></div>;
  if (q.error || !q.data || !q.data.drinks.length) return null;
  const { drinks, products, flavors } = q.data;
  const adult = !!user?.adultVerified;
  return (
    <section className="mt-8 lg:col-start-1" aria-labelledby="pair-title">
      <div className="flex items-end justify-between gap-2">
        <h2 id="pair-title" className="text-lg font-extrabold">어울리는 음료</h2>
        <Link href="/drinks" className="inline-flex min-h-12 items-center text-[14px] font-semibold text-muted underline">음료 모두 보기</Link>
      </div>
      {flavors.length > 0 && <FlavorChips flavors={flavors} className="mt-1" />}
      <ul className="mt-3 divide-y divide-line rounded-[22px] border border-line">
        {drinks.map(({ drink, reason, score }) => (
          <li key={drink.slug}>
            <Link href={`/drinks/${encodeURIComponent(drink.slug)}`} className="flex min-h-16 items-center gap-3 px-4 py-3">
              <span aria-hidden className="text-2xl">{drink.alcoholic ? "🍶" : "🍵"}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{drink.name}
                  {drink.alcoholic && adult && drink.abvRange && <span className="ml-2 text-[13px] font-semibold text-muted">도수 {drink.abvRange}</span>}
                  {!drink.alcoholic && <span className="ml-2 text-[13px] font-semibold text-muted">무알코올</span>}
                </span>
                <span className="block text-[14px] text-muted">{reason}</span>
              </span>
              <span className="shrink-0 text-right text-[13px] text-muted"><span className="block text-[15px] font-extrabold text-fg">{score}</span>어울림</span>
            </Link>
          </li>
        ))}
      </ul>
      {!adult && <p className="mt-2 text-[13px] text-muted">술은 성인 확인을 한 사람에게만 보여요.</p>}
      {products.length > 0 && (
        <div className="mt-3">
          <p className="text-[14px] font-bold text-muted">마켓에서 찾기</p>
          <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {products.filter((p) => !p.adultOnly || adult).map((p) => (
              <li key={p.id} className="w-40 shrink-0">
                <Link href={`/shop/${p.id}`} className="block">
                  <span className="block aspect-square overflow-hidden rounded-[14px]"><Cover src={p.imageUrl} alt={p.title} category={p.category === "TRADITIONAL_LIQUOR" ? "FERMENTATION" : "COOKING"} /></span>
                  <span className="mt-1 block truncate text-[14px] font-semibold">{p.title}</span>
                  <span className="block text-[13px] font-bold">{won(p.priceKrw)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
