"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, Ic, SearchIcon } from "@/components/Icons";
import { BackCircle, IconCircle } from "@/components/TopBar";
import { useEffect, useMemo, useRef, useState } from "react";
import { CONTINENTS, FOOD_TYPES, continentLabel, continentOf, inContinent, foodTypeLabel, parseCountries, t, type Continent, type FoodType, type MapFilter, type RecipeCard, type WorldMap as World } from "@sotdam/shared";
import { api } from "@/lib/api";
import { country } from "@/lib/format";
import { useAsync, useDebounced } from "@/lib/hooks";
import { CheckBox } from "@/components/ui";
import { ErrorState, Skeleton } from "@/components/states";
import { FoodIcon, MAP_HEAT, MAP_LAND, WorldMap, type WorldMapHandle } from "@/components/map/WorldMap";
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
  const map = useRef<WorldMapHandle>(null), card = useRef<HTMLDivElement>(null);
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
      <div className="map-left">
        <header className="flex min-h-[60px] items-center gap-2 px-5 pt-4">
          <div className="flex min-w-11 flex-1"><BackCircle /></div>
          <h1 className="min-w-0 truncate text-center text-[17px] font-semibold">{t("세계 레시피 지도")}</h1>
          <div className="flex min-w-11 flex-1 justify-end"><IconCircle label={big ? t("작게 보기") : t("크게 보기")} pressed={big} onClick={() => setBig((v) => !v)} className="map-grow"><Ic name="expand" size={19} exact /></IconCircle></div>
        </header>
        <div role="group" aria-label={t("대륙")} className="no-scrollbar flex gap-2 overflow-x-auto px-5 py-4">
          {[null, ...CONTINENTS].map((c) => (
            <button key={c ?? "ALL"} type="button" aria-pressed={cont === c} onClick={() => continent(c)}
              className={`h-[42px] shrink-0 rounded-[14px] border px-4 text-[15px] ${cont === c ? "border-sd-stroke-brand bg-sd-brand-solid font-semibold" : "border-line bg-stone"}`}>{c ? continentLabel[c] : t("전체")}</button>
          ))}
        </div>
        <section aria-label={t("지도")} className="map-sea">
          <WorldMap ref={map} pins={pins} cont={cont} sel={sel?.code ?? null} region={sel?.region ?? null} onPick={(c, r) => pick(c, r)} />
        </section>
      </div>

      <section aria-label={t("나라와 레시피")} className="map-panel px-5 pb-7 pt-[22px]">
        <label className="flex h-[50px] items-center gap-2.5 rounded-[16px] border border-line px-4 focus-within:border-sage">
          <SearchIcon size={20} className="shrink-0" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} placeholder={t("요리, 재료, 지역 찾기")} aria-label={t("요리, 재료, 지역 찾기")}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] !outline-none placeholder:text-muted" />
        </label>
        <div className="mt-2 flex">
          <select value={type} onChange={(e) => setType(e.target.value as FoodType | "")} aria-label={t("음식 종류")} className="chip-select max-w-full">
            <option value="">{t("모든 음식")}</option>
            {FOOD_TYPES.map((x) => <option key={x} value={x}>{`${foodTypeLabel[x]}${w?.types[x] ? ` (${w.types[x]!.toLocaleString()})` : ""}`}</option>)}
          </select>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-5">
          <Check on={old} set={setOld}>{t("옛 요리책 레시피만")}</Check>
          <Check on={photo} set={setPhoto}>{t("사진 있는 것만")}</Check>
        </div>
        <div aria-live="polite" className="mb-2 mt-[22px] flex min-h-9 items-center justify-between gap-2">
          <h2 className="sd-text-section">{w ? t("나라 {c}곳, 레시피 {n}개", { c: shown.length, n: total.toLocaleString() }) : t("세고 있어요")}{world.loading && w ? " …" : ""}</h2>
          {!plain && <button type="button" onClick={clear} className="min-h-11 shrink-0 pl-2 text-[14px] text-muted">{t("모두 풀기")}</button>}
        </div>

        <div ref={card}>
          {dish ? <DishCard card={dish} onClose={() => setDish(null)} back={sel ? country(sel.code) : undefined} />
            : sel && <CountryCard key={sel.code} code={sel.code} region={sel.region} filter={f} onRegion={(r) => setSel({ code: sel.code, region: r })} onType={(x) => setType((v) => (v === x ? "" : x))} onDish={(d) => { setDish(d); requestAnimationFrame(() => card.current?.scrollIntoView({ block: "start", behavior: "smooth" })); }} onClose={() => setSel(null)} />}
        </div>

        {!sel && (world.error && !w ? <div><ErrorState error={world.error} onRetry={world.reload} /></div> : !w ? <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[76px]" />)}</div>
          : !shown.length ? <p className="rounded-[22px] bg-stone p-6 text-center text-[15px] text-muted">{t("맞는 레시피가 없어요. 조건을 줄여 보세요.")}</p> : (
            <ul className="space-y-2">
              {shown.map((p) => (
                <li key={p.code}>
                  <button type="button" onClick={() => pick(p.code, undefined, true)} className="sd-press flex min-h-[76px] w-full items-center gap-[13px] rounded-[20px] border border-line py-2 pl-2.5 pr-4 text-left">
                    <FoodIcon type={p.main} size={56} />
                    <span className="min-w-0 flex-1"><b className="block text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{country(p.code)}</b>
                      <small className="block truncate text-[14px] leading-5 text-muted">{continentLabel[continentOf(p.code)]}, {p.top.title}</small></span>
                    <span className="text-[15px] font-semibold">{t("{n}개", { n: p.count.toLocaleString() })}</span>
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
  return <label className="relative flex min-h-11 cursor-pointer items-center gap-[9px] text-[15px]"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="peer absolute inset-0 opacity-0" /><span className="rounded-[8px] peer-focus-visible:ring-2 peer-focus-visible:ring-sage"><CheckBox checked={on} /></span>{children}</label>;
}

function Guide() {
  return (
    <details className="group mt-[22px] border-t border-line text-[14px] leading-[21px] text-muted">
      <summary className="flex min-h-[54px] cursor-pointer list-none items-center justify-between text-[16px] text-fg [&::-webkit-details-marker]:hidden">{t("지도 보는 법과 출처")}<ChevronDown size={20} className="transition-transform group-open:rotate-180" /></summary>
      <ul className="my-2 grid grid-cols-2 gap-2">{FOOD_TYPES.map((x) => <li key={x} className="flex items-center gap-2"><FoodIcon type={x} size={32} />{foodTypeLabel[x]}</li>)}</ul>
      <p className="mt-2">{t("핀 그림은 그 나라에 가장 많은 음식 종류예요. 흰 숫자표는 가까운 나라를 묶은 것이고, 숫자는 레시피 수예요.")}</p>
      <ul className="my-2 flex flex-wrap gap-x-3 gap-y-1">
        {[...MAP_HEAT].reverse().map(([m, c]) => <li key={m} className="flex items-center gap-1.5"><span className="h-4 w-4 rounded-[5px] border border-line" style={{ background: c }} />{t("{n}개부터", { n: m.toLocaleString() })}</li>)}
        <li className="flex items-center gap-1.5"><span className="h-4 w-4 rounded-[5px] border border-line" style={{ background: MAP_LAND }} />{t("아직 없어요")}</li>
      </ul>
      <p>{t("솥담에 공개된 레시피를 센 값이에요. 음식 종류는 레시피에 적힌 종류와 재료로 나눴고, 알 수 없는 것은 '그 밖의 요리'예요. 술처럼 어른만 보는 레시피는 세지 않아요.")}</p>
      <p className="mt-1">{t("핀 자리는 나라와 지역의 대략 가운데예요. 국경 표시는 정치적 입장을 뜻하지 않아요.")}</p>
      <p className="mt-1">{t("지도 그림")}: <a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer noopener" className="underline">Natural Earth</a> ({t("퍼블릭 도메인")}), <Link href="/credits" className="underline">{t("레시피 출처")}</Link></p>
    </details>
  );
}

