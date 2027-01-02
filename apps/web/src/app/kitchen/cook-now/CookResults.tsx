"use client";

import Link from "next/link";
import { useState } from "react";
import type { CookableRecipe, CookableResult, IngredientMatch, IngredientRole } from "@sotdam/shared";
import { COOKABLE_MATCH, COOKABLE_WEIGHTS, intlLocale, localized, t, won } from "@sotdam/shared";
import { errorKind } from "@/lib/errors";
import { country, flag, minutesText } from "@/lib/format";
import { Cover } from "@/components/Cover";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { Details, EstimateTag } from "@/components/v3ui";
import { cookingMethodLabel, courseLabel } from "@/lib/labels";
import { CheckIcon, ChevronDown, Glyph, Ic, XIcon } from "@/components/Icons";

/** 정렬(화면에서): 만들 수 있는 순 · 빠진 재료 적은 순 · 가진 재료 많이 쓰는 순 · 곧 기한 재료 먼저 · 시간 짧은 순 · 나라별(같은 재료 다른 나라) */
export type CookSort = "FIT" | "MISSING" | "USES" | "EXPIRING" | "TIME" | "COUNTRY";
const SORTS: CookSort[] = ["FIT", "MISSING", "USES", "EXPIRING", "TIME", "COUNTRY"];
const sortLabel: Record<CookSort, string> = localized({ FIT: "만들 수 있는 순", COUNTRY: "나라별", MISSING: "빠진 재료 적은 순", USES: "가진 재료 많이 쓰는 순", EXPIRING: "곧 기한 재료 먼저", TIME: "시간 짧은 순" });
const TIER_RANK = { READY: 0, ALMOST: 1, SHOPPING: 2 } as const;
const fit = (a: CookableRecipe, b: CookableRecipe) => b.score - a.score || a.counts.missing - b.counts.missing;
const byFit = (xs: CookableRecipe[]) => [...xs].sort(fit);
export function sortCookable(xs: CookableRecipe[], sort: CookSort): CookableRecipe[] {
  const list = [...xs];
  const tier = (a: CookableRecipe, b: CookableRecipe) => TIER_RANK[a.tier] - TIER_RANK[b.tier];
  switch (sort) {
    case "MISSING": return list.sort((a, b) => a.counts.missing - b.counts.missing || tier(a, b) || fit(a, b));
    case "USES": return list.sort((a, b) => (b.counts.have + b.counts.substitute) - (a.counts.have + a.counts.substitute) || fit(a, b));
    case "EXPIRING": return list.sort((a, b) => b.usesExpiring.length - a.usesExpiring.length || b.score - a.score);
    case "TIME": return list.sort((a, b) => a.recipe.minutes - b.recipe.minutes || tier(a, b) || fit(a, b));
    default: return list.sort((a, b) => tier(a, b) || fit(a, b));
  }
}

function SortBar({ sort, setSort }: { sort: CookSort; setSort: (s: CookSort) => void }) {
  return (
    <div className="mt-4">
      <p id="sort-label" className="text-[13px] font-bold text-muted">{t("정렬")}</p>
      <div role="radiogroup" aria-labelledby="sort-label" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
        {SORTS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={sort === k} onClick={() => setSort(k)} className="group inline-flex min-h-12 shrink-0 items-center">
            <span className={`inline-flex h-[42px] items-center whitespace-nowrap rounded-[14px] border px-[15px] text-[15px] ${sort === k ? "border-sage bg-sage font-semibold text-on-sage" : "border-line bg-stone"}`}>{sortLabel[k]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

type AddShopping = (lines: { name: string; amount?: string }[], from?: string) => void;

const roleLabel: Record<IngredientRole, string> = localized({ MAIN: "주재료", SUB: "부재료", SEASONING: "양념", GARNISH: "고명", OPTIONAL: "선택" });

export function CookResults({ result, busy, error, onRetry, maxMissing, allowSubstitutes, onAllowSubstitutes, onRaiseMissing, onAddShopping }: {
  result: CookableResult | null; busy: boolean; error: unknown; onRetry: () => void;
  maxMissing: number; allowSubstitutes: boolean; onAllowSubstitutes: () => void; onRaiseMissing: () => void; onAddShopping: AddShopping;
}) {
  const [sort, setSort] = useState<CookSort>("FIT");
  if (error && !busy) {
    if (errorKind(error) === "limit") {
      return (
        <div role="alert" className="mt-6 rounded-[24px] bg-stone px-6 py-8 text-center">
          <div aria-hidden><Glyph e="⏳" size={28} /></div>
          <p className="mt-2 text-[17px] font-extrabold">{t("조금 천천히 해 볼까요?")}</p>
          <p className="mt-1 text-[15px] text-muted">{t("1분에 30번까지 살펴볼 수 있어요. 1분쯤 뒤에 다시 눌러 봐요.")}</p>
          <button type="button" onClick={onRetry} className="mt-4 min-h-12 rounded-[14px] bg-sage px-6 font-bold text-on-sage">{t("다시 해 보기")}</button>
        </div>
      );
    }
    return <div className="mt-6"><ErrorState error={error} onRetry={onRetry} /></div>;
  }
  if (!result) {
    return (
      <div className="mt-6 space-y-3" aria-busy="true" aria-label={t("살펴보는 중이에요")}>
        <Skeleton className="h-6 w-2/3" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-[20px]" />)}
      </div>
    );
  }

  const all = [...result.ready, ...result.almost, ...result.shopping];
  const total = all.length;
  const sorted = sortCookable(all, sort);
  const recognizedOk = result.recognized.filter((r) => r.slug).length;
  return (
    <div className={`mt-6 transition-opacity ${busy ? "opacity-60" : ""}`} aria-busy={busy}>
      <div role="status" className="card p-4">
        <p className="text-[16px] font-extrabold">{t("레시피 {n}개를 살펴봤어요", { n: result.analyzedRecipes.toLocaleString(intlLocale()) })}{busy ? `, ${t("다시 살펴보는 중…")}` : ""}</p>
        <p className="mt-1 text-[14px] text-muted">
          {t("알아본 재료 {n}개", { n: recognizedOk })}{result.unrecognized.length ? `, ${t("사전에 없는 말 {n}개({list}, 이름으로 맞춰 봤어요)", { n: result.unrecognized.length, list: result.unrecognized.slice(0, 3).join(", ") + (result.unrecognized.length > 3 ? " " + t("등") : "") })}` : ""}
        </p>
        {result.basicsAssumed.length > 0 && <p className="mt-1 text-[13px] text-muted">{t("있다고 본 기본 양념: {list}", { list: result.basicsAssumed.join(", ") })}</p>}
      </div>

      {total === 0 ? (
        <div className="mt-4">
          <EmptyState emoji="🥲" title={t("맞는 요리를 찾지 못했어요")} body={t("조건을 조금 풀면 더 찾아볼 수 있어요.")}
            action={
              <div className="flex flex-col gap-2">
                {!allowSubstitutes && <button type="button" onClick={onAllowSubstitutes} className="min-h-12 rounded-[14px] bg-sage px-5 font-bold text-on-sage">{t("대체 재료 허용하기")}</button>}
                {maxMissing < 5 && <button type="button" onClick={onRaiseMissing} className="border border-line bg-white min-h-12 rounded-[15px] px-5 font-bold">{t("빠져도 되는 재료 {n}개로 늘리기", { n: maxMissing + 1 })}</button>}
                <p className="text-[13px] text-muted">{t("재료를 더 적거나 ‘자세히’에서 시간·식단 조건을 풀어 봐도 좋아요.")}</p>
              </div>
            } />
        </div>
      ) : (
        <>
          <SortBar sort={sort} setSort={setSort} />
          {sort === "FIT" ? (
            <>
              <Tier id="ready" title={t("지금 바로 만들 수 있어요")} emoji="🍳" list={byFit(result.ready)} onAddShopping={onAddShopping}
                empty={t("아직 바로 만들 수 있는 요리는 없어요. 아래에서 조금만 사면 되는 요리를 봐요.")} />
              <Tier id="almost" title={maxMissing <= 2 ? (maxMissing === 1 ? t("1개만 있으면 돼요") : t("1~2개만 있으면 돼요")) : t("{n}개까지만 있으면 돼요", { n: maxMissing })} emoji="🛒" list={byFit(result.almost)} onAddShopping={onAddShopping}
                empty={t("여기에 들어갈 요리가 없어요.")} />
              <Tier id="shopping" title={t("장보면 만들 수 있어요")} emoji="🧺" list={byFit(result.shopping)} onAddShopping={onAddShopping} collapsible />
            </>
          ) : sort === "COUNTRY" ? (
            <ByCountry list={sorted} onAddShopping={onAddShopping} />
          ) : (
            <section aria-label={t("{sort}으로 본 요리", { sort: sortLabel[sort] })} className="mt-4">
              <ul className="space-y-2.5">{sorted.map((c) => <CookRow key={c.recipe.id} c={c} onAddShopping={onAddShopping} />)}</ul>
            </section>
          )}
          {result.bestBuys.length > 0 && <BestBuys buys={result.bestBuys} onAddShopping={onAddShopping} />}
        </>
      )}

      <HowWePicked />
    </div>
  );
}

/** 같은 재료 다른 나라: 나라마다 묶어 비교한다. 잘 맞는 요리가 있는 나라부터, 나라마다 3개씩 */
function ByCountry({ list, onAddShopping }: { list: CookableRecipe[]; onAddShopping: AddShopping }) {
  const groups = new Map<string, CookableRecipe[]>();
  for (const c of list) groups.set(c.recipe.country, [...(groups.get(c.recipe.country) ?? []), c]);
  return (
    <>
      <p className="mt-4 text-[15px] text-muted">{t("같은 재료로 {n}개 나라 요리를 만들 수 있어요.", { n: groups.size })}</p>
      {[...groups].map(([code, xs]) => (
        <section key={code} aria-label={country(code)} className="mt-5">
          <h2 className="mb-3 text-[18px] font-extrabold">{country(code)} <span className="text-[14px] font-semibold text-muted">{t("{n}개", { n: xs.length })}</span></h2>
          <ul className="space-y-2.5">{xs.slice(0, 3).map((c) => <CookRow key={c.recipe.id} c={c} onAddShopping={onAddShopping} />)}</ul>
          {xs.length > 3 && <Details summary={t("{n}개 더 보기", { n: xs.length - 3 })}><ul className="space-y-2.5">{xs.slice(3).map((c) => <CookRow key={c.recipe.id} c={c} onAddShopping={onAddShopping} />)}</ul></Details>}
        </section>
      ))}
    </>
  );
}

function Tier({ id, title, emoji, list, onAddShopping, empty, collapsible }: {
  id: string; title: string; emoji: string; list: CookableRecipe[]; onAddShopping: AddShopping; empty?: string; collapsible?: boolean;
}) {
  const [open, setOpen] = useState(!collapsible);
  const head = (
    <span className="flex items-center gap-2 text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">
      <Glyph e={emoji} size={20} />{title}
      <span className="accent-soft rounded-[9px] px-2.5 py-0.5 text-[13px] font-bold">{list.length}</span>
    </span>
  );
  return (
    <section aria-labelledby={`tier-${id}`} className="mt-6">
      {collapsible ? (
        <h2 id={`tier-${id}`}>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={`tier-list-${id}`} className="flex min-h-12 w-full items-center justify-between gap-2">
            {head}<ChevronDown size={22} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </h2>
      ) : <h2 id={`tier-${id}`} className="mb-3">{head}</h2>}
      {open && (
        list.length === 0
          ? (empty ? <p className="rounded-[18px] bg-stone px-4 py-[15px] text-[14px] leading-[21px] text-muted">{empty}</p> : null)
          : <ul id={`tier-list-${id}`} className={`space-y-2.5 ${collapsible ? "mt-3" : ""}`}>{list.map((c) => <CookRow key={c.recipe.id} c={c} onAddShopping={onAddShopping} />)}</ul>
      )}
    </section>
  );
}

/** READY = 바로 가능(옅은 노랑) · ALMOST = N개만 사면(주황 옅게) · SHOPPING = 장보기 */
function TierBadge({ c }: { c: CookableRecipe }) {
  if (c.tier === "READY") return <span className="shrink-0 rounded-[9px] bg-sd-brand-weak px-2 py-0.5 text-[13px] font-semibold text-[#80590a]">{t("바로 가능")}</span>;
  if (c.tier === "ALMOST") return <span className="accent-soft shrink-0 rounded-[9px] px-2 py-0.5 text-[13px] font-bold">{t("{n}개만 사면", { n: c.counts.missing })}</span>;
  return <span className="shrink-0 rounded-[9px] border border-line px-2 py-0.5 text-[13px] font-bold text-muted">{t("장보기")}</span>;
}

function Badge({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "warn" | "sage" }) {
  const cls = tone === "warn" ? "accent-soft" : tone === "sage" ? "bg-sd-brand-weak text-[#80590a]" : "bg-stone";
  return <span className={`inline-flex min-h-6 items-center rounded-[8px] px-2 text-[13px] font-bold ${cls}`}>{children}</span>;
}

function CookRow({ c, onAddShopping }: { c: CookableRecipe; onAddShopping: AddShopping }) {
  const [open, setOpen] = useState(false);
  const r = c.recipe;
  const missing = c.ingredients.filter((i) => i.status === "MISSING" && i.role !== "OPTIONAL");
  const bodyId = `cook-${r.id}`;
  const haveN = Math.max(0, c.counts.total - c.counts.missing);
  const pct = c.counts.total ? Math.round((haveN / c.counts.total) * 100) : 0;
  return (
    <li className="card overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={bodyId} className="flex w-full gap-[13px] p-2.5 text-left">
        <span className="relative h-[62px] w-[62px] shrink-0 overflow-hidden rounded-[15px]"><Cover src={r.coverUrl} alt="" category={r.category} iconSize={28} dish={r} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2">
            <span className="line-clamp-2 flex-1 text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{r.title}</span>
            <TierBadge c={c} />
          </span>
          <span className="mt-0.5 block text-[14px] leading-5 text-muted">{minutesText(r.minutes)}, {t("맞춤 {n}%", { n: Math.round(c.score) })}{c.missingCostKrw ? `, ${t("더 살 것 약 {price}(추정)", { price: won(c.missingCostKrw) })}` : ""}</span>
          {/* 맞춤 막대: 재료 N/M개 있어요 */}
          <span className="mt-1.5 flex items-center gap-2">
            <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone"><span className="block h-full rounded-full bg-sage" style={{ width: `${pct}%` }} /></span>
            <span className="shrink-0 text-[13px] font-bold">{t("재료 {have}/{total}개 있어요", { have: haveN, total: c.counts.total })}</span>
          </span>
          {missing.length > 0
            ? <span className="mt-1 line-clamp-1 block text-[13px] text-muted"><span className="font-semibold text-fg">{t("빠진 재료")}</span>, {missing.map((m) => m.name).join(", ")}</span>
            : <span className="mt-1 block text-[13px] font-medium text-[#80590a]">{t("재료가 다 있어요")}</span>}
          {(c.usesExpiring.length > 0 || c.counts.substitute > 0 || r.course) && (
            <span className="mt-1 flex flex-wrap gap-1">
              {c.usesExpiring.length > 0 && <Badge tone="warn">{t("곧 기한 {n}", { n: c.usesExpiring.length })}</Badge>}
              {c.counts.substitute > 0 && <Badge>{t("대체 {n}", { n: c.counts.substitute })}</Badge>}
              {r.course && <Badge>{courseLabel[r.course]}</Badge>}
              {r.cookingMethod && r.cookingMethod !== "OTHER" && <Badge>{cookingMethodLabel[r.cookingMethod]}</Badge>}
            </span>
          )}
        </span>
        <ChevronDown size={20} className={`mt-1 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={bodyId} className="anim-fade border-t border-line px-4 pb-4 pt-3">
          {c.usesExpiring.length > 0 && <p className="mb-2 text-[13px]"><b>{t("곧 기한")}</b>, {t("{list}를 쓸 수 있어요", { list: c.usesExpiring.join(", ") })}</p>}
          <p className="mb-1 text-[13px] text-muted">{t("재료 {total}개, 있어요 {have}, 바꿔 쓰기 {sub}, 기본 양념 {staple}, 없어요 {missing}", { total: c.counts.total, have: c.counts.have, sub: c.counts.substitute, staple: c.counts.staple, missing: c.counts.missing })}</p>
          <ul className="divide-y divide-line">{c.ingredients.map((m, i) => <IngLine key={`${m.name}-${i}`} m={m} />)}</ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={`/recipes/${r.slug}`} className="border border-line bg-white inline-flex min-h-12 items-center rounded-[15px] px-5 text-[15px] font-bold">{t("레시피 보기")}</Link>
            {missing.length > 0 && (
              <button type="button" onClick={() => onAddShopping(missing.map((m) => ({ name: m.name, amount: m.amountText })), r.title)}
                className="border border-line bg-white inline-flex min-h-12 items-center rounded-[15px] px-5 text-[15px] font-bold">{t("빠진 재료 {n}개 장보기 목록에 넣기", { n: missing.length })}</button>
            )}
            {c.tier === "READY" && <Link href={`/recipes/${r.slug}/cook`} className="inline-flex min-h-12 items-center rounded-[14px] bg-sage px-5 text-[15px] font-bold text-on-sage">{t("요리 시작")}</Link>}
          </div>
        </div>
      )}
    </li>
  );
}

function IngLine({ m }: { m: IngredientMatch }) {
  const icon = m.status === "HAVE"
    ? <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-sage text-on-sage"><CheckIcon size={15} strokeWidth={3} /></span>
    : m.status === "SUBSTITUTE"
      ? <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-sd-brand-weak"><Ic name="refresh" size={15} exact /></span>
      : m.status === "STAPLE"
        ? <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-stone"><Glyph e="🧂" size={16} /></span>
        : <span className="flex h-7 w-7 items-center justify-center rounded-[9px] border border-line text-muted"><XIcon size={14} strokeWidth={3} /></span>;
  const statusText = m.status === "HAVE" ? t("있어요") : m.status === "SUBSTITUTE" ? t("바꿔 쓰기") : m.status === "STAPLE" ? t("기본 양념") : t("없어요");
  return (
    <li className="flex min-h-12 items-start gap-3 py-2">
      <span className="mt-0.5" aria-label={statusText} role="img">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className={`text-[15px] font-semibold ${m.status === "MISSING" ? "text-muted" : ""}`}>{m.name}</span>
          {m.amountText && <span className="text-[13px] text-muted">{m.amountText}</span>}
          <span className="rounded-[7px] bg-stone px-2 text-[13px] font-bold leading-5">{roleLabel[m.role]}</span>
          {m.status === "STAPLE" && <span className="text-[13px] text-muted">{t("기본 양념")}</span>}
        </span>
        {m.status === "HAVE" && m.matchedWith && m.matchedWith !== m.name && <span className="block text-[13px] text-muted">{t("가진 ‘{name}’로 맞췄어요", { name: m.matchedWith })}</span>}
        {m.status === "SUBSTITUTE" && m.substitute && (
          <span className="block text-[13px]">{t("대신")} <b>{m.substitute.name}</b>, {m.substitute.ratio}{m.substitute.note ? <span className="block text-muted">{m.substitute.note}</span> : null}</span>
        )}
        {m.status === "MISSING" && m.priceKrw !== undefined && <span className="flex items-center gap-1 text-[13px] text-muted">{t("약 {price}", { price: won(m.priceKrw) })} <EstimateTag /></span>}
        {m.enough === false && <span className="block text-[13px] font-semibold">{t("양이 부족해요")}</span>}
        {m.expiringSoon && <span className="block text-[13px] font-semibold">{t("곧 기한인 재료예요")}</span>}
      </span>
    </li>
  );
}

function BestBuys({ buys, onAddShopping }: { buys: CookableResult["bestBuys"]; onAddShopping: AddShopping }) {
  return (
    <section aria-labelledby="best-buys" className="card mt-6 p-4">
      <h2 id="best-buys" className="text-[18px] font-extrabold">{t("이것만 사면")}</h2>
      <p className="text-[13px] text-muted">{t("하나만 더 있으면 만들 수 있는 요리가 가장 많이 늘어나는 재료예요.")}</p>
      <ul className="mt-3 space-y-2">
        {buys.slice(0, 5).map((b) => (
          <li key={b.slug ?? b.name} className="flex items-center gap-3 border-t border-line pt-3 first:border-t-0 first:pt-0">
            <span className="min-w-0 flex-1 text-[15px]">
              {t("{name}을(를) 사면 {n}가지를 더 만들 수 있어요.", { name: b.name, n: b.unlocks })}
              {b.priceKrw !== undefined && <span className="block text-[13px] text-muted">{t("한 번 쓸 만큼 약 {price}(추정)", { price: won(b.priceKrw) })}</span>}
            </span>
            <button type="button" onClick={() => onAddShopping([{ name: b.name }], "냉장고털기")}
              className="min-h-12 shrink-0 rounded-[14px] bg-sage px-4 text-[14px] font-bold text-on-sage">{t("장보기 추가")}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HowWePicked() {
  const w = COOKABLE_WEIGHTS, m = COOKABLE_MATCH;
  return (
    <details className="card group mt-6 px-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[15px] font-bold">
        {t("어떻게 골랐나요?")}<ChevronDown size={20} className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-2 pb-4 text-[14px]">
        <p>{t("레시피마다 재료를 하나씩 맞춰 봐요. 같은 재료, 다른 이름(계란=달걀), 같은 종류, 대체 재료, 기본 양념 순서로 찾아요.")}</p>
        <p><b>{t("재료 무게")}</b>, {t("주재료 {main}, 부재료 {sub}, 양념 {seasoning}, 고명 {garnish}, 선택 재료는 점수에서 빼요.", { main: w.MAIN, sub: w.SUB, seasoning: w.SEASONING, garnish: w.GARNISH })}</p>
        <p><b>{t("맞춤 정도")}</b>, {t("있어요 {have}, 기본 양념 {staple}, 바꿔 쓰기 {sub}, 없어요 {missing}. 양을 적었는데 부족하면 절반만 쳐요.", { have: m.HAVE, staple: m.STAPLE, sub: m.SUBSTITUTE, missing: m.MISSING })}</p>
        <p><b>{t("맞춤 %")}</b>, {t("(무게×맞춤 정도)를 모두 더해 무게 합으로 나눈 값이에요. 곧 기한인 재료를 쓰면 5점을 더해요(최대 100).")}</p>
        <p>{t("주재료가 하나라도 없으면 ‘지금 바로’에는 넣지 않아요. 값은 시장 평균으로 어림한 추정이에요.")}</p>
      </div>
    </details>
  );
}
