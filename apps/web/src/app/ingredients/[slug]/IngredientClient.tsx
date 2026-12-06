"use client";

import Link from "next/link";
import type { IngredientInfo, PriceCompare } from "@sotdam/shared";
import { t, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { allergenLabel, dietLabel, ingredientGroupLabel, langLabel } from "@/lib/labels";
import { Screen, SectionTitle } from "@/components/ui";
import { SplitView } from "@/components/SplitView";
import { Cover } from "@/components/Cover";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { EstimateTag } from "@/components/v3ui";
import { errorKind } from "@/lib/errors";
import { TopBar } from "@/components/TopBar";

export function IngredientClient({ slug }: { slug: string }) {
  const q = useAsync(() => api.ingredients.get(slug), [slug]);
  const i = q.data;
  return (
    <Screen>
      <TopBar title={t("재료")} backHref="/search" />
      {q.loading ? <Skeleton className="mt-4 h-96" />
        : q.error ? (errorKind(q.error) === "notfound"
          ? <div className="mt-4"><EmptyState emoji="🥬" title={t("재료 사전에 없는 재료예요")} body={t("이름을 바꿔 찾아보거나 레시피에서 다시 눌러 봐요.")} /></div>
          : <div className="mt-4"><ErrorState error={q.error} onRetry={q.reload} /></div>)
        : i ? (
          <div className="mt-2">
            <SplitView paneLabel={t("영양과 가격")} pane={<Pane i={i} />}>
              <Main i={i} />
            </SplitView>
          </div>
        ) : null}
    </Screen>
  );
}

function Main({ i }: { i: IngredientInfo }) {
  const aliases = Object.entries(i.aliases ?? {}).filter(([, v]) => v?.length);
  return (
    <article>
      <p className="text-[14px] font-semibold text-muted">{t("재료 사전")} · {ingredientGroupLabel[i.group] ?? i.group}</p>
      <h1 className="font-serif text-[30px] font-bold leading-tight">{i.name}</h1>
      {(i.diets.length > 0 || i.allergens.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {i.diets.map((d) => <span key={d} className="rounded-full bg-tile-sage px-3 py-1 text-[13px] font-bold">{dietLabel[d]}</span>)}
          {i.allergens.map((a) => <span key={a} className="rounded-full glass px-3 py-1 text-[13px] font-bold">{t("알레르기")} · {allergenLabel[a]}</span>)}
        </div>
      )}

      <SectionTitle>{t("제철")}</SectionTitle>
      <SeasonStrip months={i.seasonMonths} />

      <SectionTitle>{t("손질하기")}</SectionTitle>
      {i.prep.length ? (
        <ol className="space-y-3">
          {i.prep.map((step, n) => (
            <li key={n} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone text-[14px] font-extrabold">{n + 1}</span>
              <p className="flex-1 pt-0.5 text-[16px]">{step}</p>
            </li>
          ))}
        </ol>
      ) : <p className="text-muted">{t("손질법을 준비하고 있어요.")}</p>}

      <SectionTitle>{t("보관하기")}</SectionTitle>
      {i.storage.length ? <ul className="space-y-2">{i.storage.map((tip, n) => <li key={n} className="rounded-[14px] glass px-4 py-3 text-[15px]">{tip}</li>)}</ul>
        : <p className="text-muted">{t("보관법을 준비하고 있어요.")}</p>}

      <SectionTitle>{t("없으면 이걸로")}</SectionTitle>
      {i.substitutes.length ? (
        <ul className="divide-y divide-line rounded-[18px] glass">
          {i.substitutes.map((s, n) => (
            <li key={n} className="px-4 py-3">
              <p className="font-bold">{s.slug ? <Link href={`/ingredients/${encodeURIComponent(s.slug)}`} className="underline">{s.name}</Link> : s.name} <span className="ml-1 text-[14px] font-semibold text-muted">{s.ratio}</span></p>
              {s.note && <p className="text-[14px] text-muted">{s.note}</p>}
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">{t("알려진 대체 재료가 없어요.")}</p>}

      {aliases.length > 0 && (
        <>
          <SectionTitle>{t("다른 나라 이름")}</SectionTitle>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
            {aliases.map(([lang, names]) => (
              <div key={lang} className="contents"><dt className="text-muted">{langLabel[lang] ?? lang}</dt><dd lang={lang}>{names.join(", ")}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-[13px] text-muted">{t("찾기에서 이 이름으로 써도 {name}(으)로 찾아 줘요.", { name: i.name })}</p>
        </>
      )}
      <p className="mt-8 text-[13px] text-muted">{t("출처: {source}", { source: i.source })}</p>
      <Link href={`/search?q=${encodeURIComponent(i.name)}`} className="mt-4 inline-flex min-h-12 items-center rounded-[18px] bg-stone px-5 font-bold">{t("{name}(으)로 만드는 레시피 찾기", { name: i.name })}</Link>
    </article>
  );
}

function SeasonStrip({ months }: { months: number[] }) {
  const now = new Date().getMonth() + 1;
  return (
    <div>
      <ol className="grid grid-cols-12 gap-1" aria-label={months.length ? t("제철: {months}월", { months: months.join(", ") }) : t("제철 정보 없음")}>
        {Array.from({ length: 12 }, (_, k) => k + 1).map((m) => (
          <li key={m} className={`flex h-12 items-center justify-center rounded-[10px] text-[13px] font-bold ${months.includes(m) ? "bg-olive text-white" : "bg-stone text-muted"} ${m === now ? "ring-2 ring-fg" : ""}`}>{m}</li>
        ))}
      </ol>
      <p className="mt-2 text-[14px] text-muted">{months.length ? (months.includes(now) ? t("지금이 제철이에요.") : t("제철은 {months}월이에요.", { months: months.join("·") })) : t("언제나 구하기 쉬운 재료예요.")}</p>
    </div>
  );
}

function Pane({ i }: { i: IngredientInfo }) {
  const cmp = useAsync(() => api.ingredients.compare(i.slug), [i.slug]);
  return (
    <div className="space-y-5">
      <section className="rounded-[18px] glass p-5">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">{t("100g 영양")} <EstimateTag /></h2>
        {i.per100g ? (
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 text-[15px]">
            <dt className="text-muted">{t("열량")}</dt><dd className="font-bold">{i.per100g.kcal}kcal</dd>
            <dt className="text-muted">{t("탄수화물")}</dt><dd className="font-bold">{i.per100g.carbs}g</dd>
            <dt className="text-muted">{t("단백질")}</dt><dd className="font-bold">{i.per100g.protein}g</dd>
            <dt className="text-muted">{t("지방")}</dt><dd className="font-bold">{i.per100g.fat}g</dd>
            <dt className="text-muted">{t("나트륨")}</dt><dd className="font-bold">{i.per100g.sodiumMg}mg</dd>
          </dl>
        ) : <p className="mt-2 text-[15px] text-muted">{t("영양 정보를 준비하고 있어요.")}</p>}
        <p className="mt-2 text-[13px] text-muted">{t("근사값이에요. 출처: {source}", { source: i.source })}</p>
      </section>
      <section className="rounded-[18px] glass p-5">
        <h2 className="text-lg font-extrabold">{t("마켓 100g당 가격")}</h2>
        {i.pricePer100gKrw !== undefined && (
          <p className="mt-1 flex items-center gap-2 text-[14px] text-muted">{t("시장 평균 {price}", { price: won(i.pricePer100gKrw) })} <EstimateTag /></p>
        )}
        {cmp.loading ? <Skeleton className="mt-3 h-32" /> : cmp.error ? <div className="mt-3"><ErrorState compact error={cmp.error} onRetry={cmp.reload} /></div>
          : <Compare data={cmp.data} />}
      </section>
    </div>
  );
}

function Compare({ data }: { data?: PriceCompare }) {
  const list = (data?.products ?? []).slice().sort((a, b) => (a.unitPricePer100gKrw ?? Infinity) - (b.unitPricePer100gKrw ?? Infinity));
  if (!list.length) return <p className="mt-3 text-[15px] text-muted">{t("마켓에 연결된 상품이 아직 없어요.")}</p>;
  const cheapest = list[0].unitPricePer100gKrw;
  return (
    <ul className="mt-3 divide-y divide-line">
      {list.map((p) => (
        <li key={p.id}>
          <Link href={`/shop#product-${p.id}`} className="flex min-h-16 items-center gap-3 py-2">
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[10px]"><Cover src={p.imageUrl} alt="" iconSize={18} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{p.title}</span>
              <span className="block text-[13px] text-muted">{p.seller.displayName} · {won(p.priceKrw)}{p.netGrams ? ` · ${p.netGrams}g` : ""}</span>
              {cheapest !== undefined && p.unitPricePer100gKrw === cheapest && <span className="block text-[12px] font-bold text-olive dark:text-ok">{t("100g당 가장 싸요")}</span>}
            </span>
            <span className="text-right text-[15px] font-extrabold">{p.unitPricePer100gKrw !== undefined ? won(p.unitPricePer100gKrw) : "–"}<span className="block text-[12px] font-normal text-muted">{t("100g당")}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
