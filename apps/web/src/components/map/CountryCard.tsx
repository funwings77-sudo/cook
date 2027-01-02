"use client";

import Link from "next/link";
import { useState } from "react";
import { FOOD_TYPES, continentLabel, continentOf, foodTypeLabel, regionLabel, t, type CookingMethod, type FoodType, type Level, type MapFilter, type RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { country, level, minutesText } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { cookingMethodLabel } from "@/lib/labels";
import { Cover } from "@/components/Cover";
import { ErrorState, Skeleton } from "@/components/states";
import { FoodIcon } from "./WorldMap";
import { Glyph, XIcon } from "@/components/Icons";

const num = (n: number) => n.toLocaleString();
const H = ({ children }: { children: string }) => <h3 className="mb-2 mt-[22px] text-[17px] font-semibold leading-[25px] tracking-[-0.5px]">{children}</h3>;

/** 나라 하나를 자세히: 수 · 사진 · 시간 · 열량 · 종류 · 난이도 · 조리법 · 재료 · 지역 · 옛 책 · 대표 요리 · 레시피 목록. 모두 실제 레시피를 센 값 */
export function CountryCard({ code, region, filter, onRegion, onType, onDish, onClose }: {
  code: string; region?: string; filter: MapFilter; onRegion: (r?: string) => void; onType: (x: FoodType) => void; onDish: (r: RecipeCard) => void; onClose: () => void;
}) {
  const key = JSON.stringify(filter);
  const q = useAsync(() => api.worldMap.country(code, filter), [code, key], true, `map:${code}:${key}`);
  const d = q.data;
  const facts: [string, string, string?][] = !d ? [] : [
    [t("레시피"), t("{n}개", { n: num(d.count) })],
    [t("사진 있는 것"), t("{n}개", { n: num(d.withPhoto) })],
    [t("30분 안에 되는 것"), t("{n}개", { n: num(d.quick) })],
    ...(d.avgMinutes ? [[t("보통 걸리는 시간"), minutesText(d.avgMinutes), t("가운데 값")] as [string, string, string]] : []),
    ...(d.avgKcal ? [[t("1인분 열량"), `${num(d.avgKcal)}kcal`, t("가운데 값, 추정")] as [string, string, string]] : []),
    ...(d.withStepPhotos ? [[t("단계 사진 있는 것"), t("{n}개", { n: num(d.withStepPhotos) })] as [string, string]] : []),
    ...(d.untranslated ? [[t("원문 그대로인 것"), t("{n}개", { n: num(d.untranslated) }), t("아직 번역 전")] as [string, string, string]] : []),
  ];
  const max = d ? Math.max(1, ...Object.values(d.types)) : 1;
  return (
    <article aria-label={country(code)}>
      <div className="card relative p-[18px]">
        <button type="button" onClick={onClose} aria-label={t("닫기")} className="absolute right-2 top-2 grid h-11 w-11 place-items-center"><XIcon size={19} /></button>
        <h2 className="mr-11 text-[21px] font-semibold leading-[29px] tracking-[-0.7px]">{country(code)}</h2>
        {q.error && !d ? (<div className="mt-3"><ErrorState compact error={q.error} onRetry={q.reload} /></div>) : !d ? <Skeleton className="mt-3 h-60" /> : (
          <>
            <p className="mt-1 text-[14px] leading-5 text-muted">{continentLabel[continentOf(code)]}, {t("나라 {of}곳 가운데 레시피가 {rank}번째로 많아요", { of: d.ofCountries, rank: d.rank })}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              {facts.map(([k, v, s]) => <div key={k} className="rounded-[17px] bg-stone px-[15px] py-[13px]"><dt className="text-[13px] leading-[18px] text-muted">{k}</dt><dd className="text-[18px] font-semibold leading-[26px] tracking-[-0.5px]">{v}</dd>{s && <dd className="text-[13px] leading-[18px] text-muted">{s}</dd>}</div>)}
            </dl>

            {d.picks.length > 0 && (<><H>{t("대표 요리")}</H>
              <ul className="no-scrollbar -mx-[18px] flex gap-3 overflow-x-auto px-[18px]">
                {d.picks.map((r) => (
                  <li key={r.id} className="w-[136px] shrink-0"><button type="button" onClick={() => onDish(r)} className="sd-press block w-full text-left">
                    <span className="block aspect-square overflow-hidden rounded-[15px]"><Cover src={r.coverUrl} alt="" category={r.category} dish={r} /></span>
                    <b lang={r.source?.textLanguage} className="mt-1.5 line-clamp-2 text-[15px] leading-snug">{r.title}</b><small className="text-[13px] text-muted">{minutesText(r.minutes)}</small></button></li>
                ))}
              </ul></>)}

            <H>{t("음식 종류")}</H>
            <ul className="space-y-1">
              {FOOD_TYPES.filter((x) => d.types[x]).sort((a, b) => d.types[b]! - d.types[a]!).map((x) => (
                <li key={x}><button type="button" aria-pressed={filter.type === x} onClick={() => onType(x)} className={`grid min-h-11 w-full grid-cols-[28px_minmax(0,7.5em)_1fr_auto] items-center gap-2 rounded-[12px] px-1 text-left text-[14px] ${filter.type === x ? "bg-sd-brand-weak font-semibold" : ""}`}>
                  <FoodIcon type={x} size={28} /><span>{foodTypeLabel[x]}</span>
                  <span className="h-2 overflow-hidden rounded-[4px] bg-stone"><span className="block h-full rounded-[4px] bg-sage" style={{ width: `${Math.max(2, (d.types[x]! / max) * 100)}%` }} /></span>
                  <span>{num(d.types[x]!)}</span></button></li>
              ))}
            </ul>

            <H>{t("난이도와 조리법")}</H>
            <p className="flex flex-wrap gap-1.5 text-[14px] font-semibold">
              {(["EASY", "MEDIUM", "CHALLENGE"] as Level[]).filter((l) => d.levels[l]).map((l) => <span key={l} className="rounded-[10px] bg-stone px-[11px] py-1">{level(l)} {num(d.levels[l])}</span>)}
              {Object.entries(d.methods).map(([m, n]) => <span key={m} className="rounded-[14px] bg-sd-brand-weak px-[11px] py-1 !rounded-[10px]">{cookingMethodLabel[m as CookingMethod] ?? m} {num(n)}</span>)}
            </p>

            {d.ingredients.length > 0 && (<><H>{t("자주 쓰는 재료")}</H>
              <ol className="flex flex-wrap gap-1.5 text-[14px] font-semibold">
                {d.ingredients.map((x) => <li key={x.name}><Link href={`/search?country=${code}&q=${encodeURIComponent(x.name)}`} className="inline-flex min-h-[42px] items-center rounded-[14px] border border-line px-[13px] font-medium">{x.name} <span className="ml-1 text-muted">{num(x.count)}</span></Link></li>)}
              </ol><p className="mt-1.5 text-[13px] text-muted">{t("물·소금·설탕처럼 어디에나 쓰는 것은 뺐어요. 한국어로 옮긴 레시피만 셌어요.")}</p></>)}

            {d.regions.length > 0 && (<><H>{t("향토 지역")}</H>
              <ul className="flex flex-wrap gap-1.5 text-[14px] font-semibold">
                {d.regions.map((x) => <li key={x.name}><button type="button" aria-pressed={region === x.name} onClick={() => onRegion(region === x.name ? undefined : x.name)} className={`min-h-[42px] rounded-[14px] border px-[13px] font-medium ${region === x.name ? "border-sd-stroke-brand bg-sd-brand-weak" : "border-line"}`}>{regionLabel(x.name)} {num(x.count)}</button></li>)}
              </ul></>)}

            {(d.fastest || d.longest) && (<><H>{t("가장 빠른 요리와 오래 걸리는 요리")}</H>
              <ul className="space-y-1 text-[15px]">
                {d.fastest?.slug && <li><Glyph e="⚡" size={15} className="mr-1.5" /><Link href={`/recipes/${d.fastest.slug}`} className="font-semibold underline">{d.fastest.title}</Link></li>}
                {d.longest?.slug && <li><Glyph e="⏱" size={15} className="mr-1.5" /><Link href={`/recipes/${d.longest.slug}`} className="font-semibold underline">{d.longest.title}</Link></li>}
              </ul></>)}

            {d.books.length > 0 && (<><H>{t("옛 요리책에 실린 것")}</H>
              <ul className="space-y-1.5">
                {d.books.map((b) => <li key={b.code}><Link href={`/time-travel/${b.code}`} className="flex min-h-11 items-center gap-3 rounded-[14px] bg-stone px-3.5 py-2 text-[14px]"><b className="text-[17px]">{b.about ? t("{n}년대", { n: 1800 }) : t("{n}년", { n: b.year })}</b><span lang="und" className="min-w-0 flex-1 truncate">{b.title}</span><b>{t("{n}개", { n: num(b.count) })}</b></Link></li>)}
              </ul></>)}
            <div className="mt-[22px]"><Link href={`/search?country=${code}`} className="flex min-h-[54px] items-center justify-center rounded-[17px] border border-line bg-white px-5 text-[15px] font-semibold">{t("찾기에서 더 자세히 거르기")}</Link></div>
          </>
        )}
      </div>
      {d && <Dishes key={`${code}:${region ?? ""}:${key}`} code={code} region={region} filter={filter} onDish={onDish} onAll={() => onRegion(undefined)} />}
    </article>
  );
}

function Dishes({ code, region, filter, onDish, onAll }: { code: string; region?: string; filter: MapFilter; onDish: (r: RecipeCard) => void; onAll: () => void }) {
  const q = useAsync(() => api.worldMap.recipes(code, { ...filter, region, size: 20 }), []);
  const [more, setMore] = useState<RecipeCard[]>([]), [page, setPage] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null);
  const items = [...(q.data?.items ?? []), ...more], total = q.data?.total ?? 0;
  async function next() {
    setBusy(true); setErr(null);
    try { const p = await api.worldMap.recipes(code, { ...filter, region, page: page + 1, size: 20 }); setMore((m) => [...m, ...p.items]); setPage(page + 1); } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  return (
    <section aria-label={t("레시피 목록")}>
      <p className="flex flex-wrap items-center gap-2 pb-2 pt-[22px] text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{region ? regionLabel(region) : country(code)} {q.data ? t("레시피 {n}개", { n: num(total) }) : ""}
        {region && <button type="button" onClick={onAll} className="min-h-10 px-1 text-[14px] font-semibold underline">{t("나라 전체 보기")}</button>}</p>
      {q.error && !q.data ? <ErrorState compact error={q.error} onRetry={q.reload} /> : !q.data ? <div className="space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div> : (
        <ul className="space-y-2">{items.map((r) => (
          <li key={r.id}><button type="button" onClick={() => onDish(r)} className="sd-press flex min-h-[76px] w-full items-center gap-[13px] rounded-[20px] border border-line py-2 pl-2.5 pr-4 text-left">
            <span className="h-14 w-14 shrink-0 overflow-hidden rounded-[14px]"><Cover src={r.coverUrl} alt="" category={r.category} dish={r} iconSize={22} /></span>
            <span className="min-w-0 flex-1"><b lang={r.source?.textLanguage} className="line-clamp-2 text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{r.title}</b>
              <small className="block truncate text-[14px] text-muted">{[minutesText(r.minutes), t("재료 {n}가지", { n: r.totalIngredients }), r.region && regionLabel(r.region)].filter(Boolean).join(", ")}</small></span></button></li>
        ))}</ul>
      )}
      {!!err && <div className="p-4"><ErrorState compact error={err} onRetry={() => void next()} /></div>}
      {items.length < total && !err && <button type="button" disabled={busy} onClick={() => void next()} className="mt-2 min-h-[54px] w-full rounded-[17px] border border-line text-[16px] font-semibold">{busy ? t("불러오는 중") : t("더 보기 ({n}개 남음)", { n: num(total - items.length) })}</button>}
    </section>
  );
}
