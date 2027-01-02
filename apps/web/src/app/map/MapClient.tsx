"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CONTINENTS, FOOD_PIN, FOOD_TYPES, HEAT, LAND, continentLabel, continentOf, inContinent, foodTypeLabel, parseCountries, t, type Continent, type FoodType, type MapFilter, type RecipeCard, type WorldMap as World } from "@sotdam/shared";
import { api } from "@/lib/api";
import { country, flag } from "@/lib/format";
import { useAsync, useDebounced } from "@/lib/hooks";
import { ErrorState, Skeleton } from "@/components/states";
import { FoodIcon, WorldMap, type WorldMapHandle } from "@/components/map/WorldMap";
import { CountryCard } from "@/components/map/CountryCard";
import { DishCard } from "@/components/map/DishCard";

/**
 * 세계 레시피 지도: 위(넓은 화면은 왼쪽) 지도, 아래(오른쪽) 거르기 · 나라 상세 · 목록. 로그인 없이 쓴다.
 * 폭 900px 이상에서는 화면 전체를 쓰고, 그보다 좁으면 다른 화면처럼 기둥 안에 놓는다('크게 보기'로 지도를 키운다).
 */
export function MapClient({ initial }: { initial?: World }) {
  const sp = useSearchParams();
  const [cont, setCont] = useState<Continent | null>(null);
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [type, setType] = useState<FoodType | "">(FOOD_TYPES.includes(sp.get("type") as FoodType) ? (sp.get("type") as FoodType) : "");
  const [old, setOld] = useState(sp.get("old") === "1");
  const [photo, setPhoto] = useState(false);
  const [sel, setSel] = useState<{ code: string; region?: string } | null>(() => { const c = parseCountries(sp.get("country"))[0]; return c ? { code: c } : null; });
  const [dish, setDish] = useState<RecipeCard | null>(null);
  const [big, setBig] = useState(false);
  const dq = useDebounced(q.trim(), 350);
  const f: MapFilter = useMemo(() => ({ type: type || undefined, q: dq || undefined, old, photo }), [type, dq, old, photo]);
  const plain = !type && !dq && !old && !photo, key = JSON.stringify(f);
  const world = useAsync(() => api.worldMap.world(f), [key], true, `map:${key}`, plain ? initial : undefined);
  const map = useRef<WorldMapHandle>(null), card = useRef<HTMLDivElement>(null), top = useRef<HTMLDivElement>(null);
  const [topH, setTopH] = useState(112);
  useEffect(() => { if (top.current) setTopH(top.current.offsetHeight + 12); }, [big]);
  // 거르는 동안에는 앞 지도를 그대로 둔다(깜빡이지 않게)
  const last = useRef<World | undefined>(initial);
  if (world.data) last.current = world.data;
  const w = world.data ?? last.current;
  const pins = w?.pins ?? [];
  const shown = pins.filter((p) => inContinent(p.code, cont)), total = shown.reduce((a, p) => a + p.count, 0);

  const first = useRef(true);
  useEffect(() => { // 주소로 나라를 골라 들어왔으면 지도가 준비된 뒤 그 나라로
    if (first.current && sel && w) { const id = setTimeout(() => { first.current = false; map.current?.flyCountry(sel.code); }, 400); return () => clearTimeout(id); }
  }, [sel, w]);
  function pick(code: string, region?: string, move = false) {
    first.current = false;
    setSel({ code, region }); setDish(null);
    if (move) map.current?.flyCountry(code);
    requestAnimationFrame(() => card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }
  function continent(c: Continent | null) { setCont(c); setSel(null); setDish(null); map.current?.flyContinent(c); }
  function clear() { setQ(""); setType(""); setOld(false); setPhoto(false); }

  return (
    <div className={`map-page ${big ? "is-big" : ""}`}>
      <section aria-label={t("지도")} className="map-sea">
        <WorldMap ref={map} pins={pins} cont={cont} sel={sel?.code ?? null} region={sel?.region ?? null} onPick={(c, r) => pick(c, r)} top={topH} />
        <div ref={top} className="pointer-events-none absolute inset-x-0 top-0 pl-4 pt-3">
          <div className="flex items-start gap-2 pr-3">
            <Link href="/" aria-label={t("뒤로")} className="pointer-events-auto grid h-11 w-9 shrink-0 place-items-center text-[26px] font-bold text-white">‹</Link>
            <h1 className="map-title flex-1 pt-1">{t("세계 레시피 지도")}</h1>
            <button type="button" onClick={() => setBig((v) => !v)} className="map-grow pointer-events-auto min-h-11 shrink-0 rounded-full bg-[#083742] px-3.5 text-[14px] font-bold text-white">{big ? t("작게 보기") : t("크게 보기")}</button>
          </div>
          <div role="group" aria-label={t("대륙")} className="no-scrollbar pointer-events-auto mt-1.5 flex gap-1.5 overflow-x-auto py-1 pr-4">
            {[null, ...CONTINENTS].map((c) => (
              <button key={c ?? "ALL"} type="button" aria-pressed={cont === c} onClick={() => continent(c)}
                className={`min-h-11 shrink-0 rounded-full px-[15px] text-[15px] font-semibold ${cont === c ? "bg-white text-[#10262c]" : "bg-[#083742] text-white"}`}>{c ? continentLabel[c] : t("전체")}</button>
            ))}
          </div>
        </div>
      </section>

      <section aria-label={t("나라와 레시피")} className="map-panel">
        <div className="grid gap-2 border-b border-line px-4 pb-3 pt-4">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} placeholder={t("요리, 재료, 지역 찾기")} aria-label={t("요리, 재료, 지역 찾기")}
            className="h-12 w-full rounded-[12px] border border-[#6d8388] bg-white px-3.5 text-[16px] text-[#10262c]" />
          <select value={type} onChange={(e) => setType(e.target.value as FoodType | "")} aria-label={t("음식 종류")} className="h-12 w-full rounded-[12px] border border-[#6d8388] bg-white px-3 text-[16px] text-[#10262c]">
            <option value="">{t("모든 음식")}</option>
            {FOOD_TYPES.map((x) => <option key={x} value={x}>{`${FOOD_PIN[x].emoji} ${foodTypeLabel[x]}${w?.types[x] ? ` (${w.types[x]!.toLocaleString()})` : ""}`}</option>)}
          </select>
          <div className="flex flex-wrap gap-x-5">
            <Check on={old} set={setOld}>{t("옛 요리책 레시피만")}</Check>
            <Check on={photo} set={setPhoto}>{t("사진 있는 것만")}</Check>
          </div>
          <p aria-live="polite" className="flex items-center gap-2 text-[14px] text-muted">
            {w ? t("나라 {c}곳 · 레시피 {n}개", { c: shown.length, n: total.toLocaleString() }) : t("세고 있어요")}{world.loading && w ? " …" : ""}
            {!plain && <button type="button" onClick={clear} className="min-h-9 px-1 font-bold text-fg underline">{t("모두 풀기")}</button>}
          </p>
        </div>

        <div ref={card}>
          {dish ? <DishCard card={dish} onClose={() => setDish(null)} back={sel ? country(sel.code) : undefined} />
            : sel && <CountryCard key={sel.code} code={sel.code} region={sel.region} filter={f} onRegion={(r) => setSel({ code: sel.code, region: r })} onType={(x) => setType((v) => (v === x ? "" : x))} onDish={(d) => { setDish(d); requestAnimationFrame(() => card.current?.scrollIntoView({ block: "start", behavior: "smooth" })); }} onClose={() => setSel(null)} />}
        </div>

        {!sel && (world.error && !w ? <div className="p-4"><ErrorState error={world.error} onRetry={world.reload} /></div> : !w ? <div className="space-y-2 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16" />)}</div>
          : !shown.length ? <p className="p-6 text-center text-[16px] text-muted">{t("맞는 레시피가 없어요. 조건을 줄여 보세요.")}</p> : (
            <ul>
              {shown.map((p) => (
                <li key={p.code}>
                  <button type="button" onClick={() => pick(p.code, undefined, true)} className="sd-press grid w-full grid-cols-[34px_1fr_auto] items-center gap-3 border-b border-line px-4 py-3 text-left">
                    <FoodIcon type={p.main} />
                    <span className="min-w-0"><b className="block text-[16px] leading-snug"><span aria-hidden>{flag(p.code)}</span> {country(p.code)}</b>
                      <small className="block truncate text-[14px] text-muted">{continentLabel[continentOf(p.code)]} · {p.top.title}</small></span>
                    <span className="text-[15px] font-bold">{t("{n}개", { n: p.count.toLocaleString() })}</span>
                  </button>
                </li>
              ))}
            </ul>
          ))}
        <Guide />
      </section>
    </div>
  );
}

function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: string }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px]"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-5 w-5 accent-[#d8322a]" />{children}</label>;
}

function Guide() {
  return (
    <details className="border-t border-line px-4 py-3 text-[14px] text-muted">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-fg">{t("지도 보는 법과 출처")}</summary>
      <ul className="my-2 grid grid-cols-2 gap-2">{FOOD_TYPES.map((x) => <li key={x} className="flex items-center gap-2"><FoodIcon type={x} size={26} />{foodTypeLabel[x]}</li>)}</ul>
      <p className="mt-2">{t("핀 그림은 그 나라에 가장 많은 음식 종류예요. 빨간 동그라미는 가까운 나라를 묶은 것이고, 숫자는 레시피 수예요.")}</p>
      <ul className="my-2 flex flex-wrap gap-x-3 gap-y-1">
        {[...HEAT].reverse().map(([m, c]) => <li key={m} className="flex items-center gap-1.5"><span className="h-4 w-4 rounded" style={{ background: c }} />{t("{n}개부터", { n: m.toLocaleString() })}</li>)}
        <li className="flex items-center gap-1.5"><span className="h-4 w-4 rounded" style={{ background: LAND }} />{t("아직 없어요")}</li>
      </ul>
      <p>{t("솥담에 공개된 레시피를 센 값이에요. 음식 종류는 레시피에 적힌 종류와 재료로 나눴고, 알 수 없는 것은 '그 밖의 요리'예요. 술처럼 어른만 보는 레시피는 세지 않아요.")}</p>
      <p className="mt-1">{t("핀 자리는 나라와 지역의 대략 가운데예요. 국경 표시는 정치적 입장을 뜻하지 않아요.")}</p>
      <p className="mt-1">{t("지도 그림")}: <a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer noopener" className="underline">Natural Earth</a> ({t("퍼블릭 도메인")}) · <Link href="/credits" className="underline">{t("레시피 출처")}</Link></p>
    </details>
  );
}

