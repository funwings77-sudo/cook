"use client";

import Link from "next/link";
import type { FlavorTag, IngredientGuide, RecipeDetail, RecipeGuides } from "@sotdam/shared";
import { pairingReason, won, t } from "@sotdam/shared";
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
    <p className={`flex flex-wrap items-center gap-1.5 text-[13px] ${className}`} aria-label={t("맛")}>
      <span className="font-semibold text-muted">{t("맛")}</span>
      {flavors.map((f) => <span key={f} className="rounded-full glass px-2 font-semibold leading-5">{flavorLabel[f]}</span>)}
    </p>
  );
}

/** 이 레시피에 쓰는 도구 + 마켓에서 파는 맞는 주방용품 */
export function RecipeToolsPanel({ recipe }: { recipe: RecipeDetail }) {
  const q = useAsync(() => api.recipes.tools(recipe.id), [recipe.id]);
  if (q.loading) return <div className="mt-6"><Skeleton className="h-28" /></div>;
  if (q.error || !q.data || (!q.data.tools.length && !q.data.products.length)) return null;
  const { tools, products } = q.data;
  return (
    <section className="glass mt-6 rounded-[18px] p-4 shadow-soft" aria-labelledby="tools-title">
      <h2 id="tools-title" className="text-lg font-extrabold">{t("필요한 도구")}</h2>
      {tools.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {tools.map((tool) => <li key={tool} className="rounded-full bg-stone px-3 py-1.5 text-[15px] font-semibold">{tool}</li>)}
        </ul>
      )}
      {products.length > 0 && (
        <>
          <p className="mt-4 text-[14px] font-bold text-muted">{t("마켓에서 파는 도구")}</p>
          <ul className="mt-2 grid gap-2">
            {products.map((p) => (
              <li key={p.id}>
                <Link href={`/shop/${p.id}`} className="flex min-h-16 items-center gap-3 rounded-[14px] glass p-2">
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

/** 재료 고르는 법: 이 레시피 재료의 고르는 법·손질과 보관·먹는 법(농진청 자료, 펼쳐 보기) */
export function IngredientGuidesPanel({ recipe }: { recipe: RecipeDetail }) {
  const q = useAsync(() => api.recipes.guides(recipe.id), [recipe.id]);
  if (q.loading || q.error || !q.data || !q.data.guides.length) return null;
  return (
    <section className="glass mt-6 rounded-[18px] p-4 shadow-soft" aria-labelledby="guide-title">
      <h2 id="guide-title" className="text-lg font-extrabold">{t("재료 고르는 법")}</h2>
      <GuideList guides={q.data.guides} source={q.data.source} />
    </section>
  );
}

/** 식재료 안내 목록(눌러 펼치기) + 출처 — 레시피 화면·제철 화면이 같이 쓴다 */
export function GuideList({ guides, source }: { guides: IngredientGuide[]; source: RecipeGuides["source"] | undefined }) {
  const parts = (g: IngredientGuide) => ([[t("고르는 법"), g.choose], [t("손질·보관"), g.prep], [t("먹는 법"), g.eat]] as const).filter(([, xs]) => xs.length > 0);
  return (
    <>
      <ul className="mt-3 grid gap-2">
        {guides.map((g) => (
          <li key={g.name}>
            <details className="group rounded-[14px] glass">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-bold">
                <span className="min-w-0">
                  <span className="block truncate">{g.ingredient}</span>
                  {g.months.length > 0 && <span className="block text-[13px] font-semibold text-muted">{t("제철 {months}", { months: g.months.map((m) => t("{m}월", { m })).join(", ") })}</span>}
                </span>
                <span aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-180">▾</span>
              </summary>
              <div className="space-y-3 border-t border-line px-4 pb-4 pt-3 text-[15px] leading-relaxed" lang="ko">
                {parts(g).map(([label, xs]) => (
                  <div key={label}>
                    <h3 className="text-[13px] font-bold text-muted">{label}</h3>
                    <ul className="mt-1 list-disc space-y-1 pl-5">{xs.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  </div>
                ))}
              </div>
            </details>
          </li>
        ))}
      </ul>
      {source && (
        <p className="mt-3 text-[13px] leading-snug text-muted">
          {t("출처")} · {source.attribution} · <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline">{t("출처 보기")}</a>
        </p>
      )}
    </>
  );
}

/** 어울리는 음료(미성년·비로그인은 서버가 무알코올만 내려 줌) */
export function PairingsPanel({ recipe }: { recipe: RecipeDetail }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.recipes.pairings(recipe.id), [recipe.id, user?.id], ready);
  if (q.loading || !ready) return <div className="mt-6"><Skeleton className="h-32" /></div>;
  if (q.error || !q.data || !q.data.drinks.length) return null;
  const { drinks, products, flavors } = q.data;
  const adult = !!user?.adultVerified;
  return (
    <section className="glass mt-6 rounded-[18px] p-4 shadow-soft" aria-labelledby="pair-title">
      <div className="flex items-end justify-between gap-2">
        <h2 id="pair-title" className="text-lg font-extrabold">{t("어울리는 음료")}</h2>
        <Link href="/drinks" className="inline-flex min-h-12 items-center text-[14px] font-semibold text-muted underline">{t("음료 모두 보기")}</Link>
      </div>
      {flavors.length > 0 && <FlavorChips flavors={flavors} className="mt-1" />}
      <ul className="mt-3 divide-y divide-line rounded-[18px] glass">
        {drinks.map(({ drink, reason, score, flavors: why }) => (
          <li key={drink.slug}>
            <Link href={`/drinks/${encodeURIComponent(drink.slug)}`} className="flex min-h-16 items-center gap-3 px-4 py-3">
              <span aria-hidden className="text-2xl">{drink.alcoholic ? "🍶" : "🍵"}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{drink.name}
                  {drink.alcoholic && adult && drink.abvRange && <span className="ml-2 text-[13px] font-semibold text-muted">{t("도수 {abv}", { abv: drink.abvRange })}</span>}
                  {!drink.alcoholic && <span className="ml-2 text-[13px] font-semibold text-muted">{t("무알코올")}</span>}
                </span>
                <span className="block text-[14px] text-muted">{pairingReason({ reason, flavors: why }, (f) => flavorLabel[f as FlavorTag])}</span>
              </span>
              <span className="shrink-0 text-right text-[13px] text-muted"><span className="block text-[15px] font-extrabold text-fg">{score}</span>{t("어울림")}</span>
            </Link>
          </li>
        ))}
      </ul>
      {!adult && <p className="mt-2 text-[13px] text-muted">{t("술은 성인 확인을 한 사람에게만 보여요.")}</p>}
      {products.length > 0 && (
        <div className="mt-3">
          <p className="text-[14px] font-bold text-muted">{t("마켓에서 찾기")}</p>
          <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {products.filter((p) => !p.adultOnly || adult).map((p) => (
              <li key={p.id} className="w-40 shrink-0">
                <Link href={`/shop/${p.id}`} className="block">
                  <span className="block aspect-square overflow-hidden rounded-[14px]"><Cover src={p.imageUrl} alt={p.title} category={p.category === "TRADITIONAL_LIQUOR" ? "FERMENTATION" : "COOKING"} food={false} /></span>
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
