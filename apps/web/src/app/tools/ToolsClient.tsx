"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  HOUSEHOLD_ML, abvFromGravity, bakersFormula, brinePercent, bulkFermentHours, changeHydration, hydrometerCorrection, makgeolliRatio,
  multiStageBrew, nutrientSchedule, parseAmount, potentialAbv, saltForBrine, scaleFormula, starterFeed, sugarBreak, sugarDropRatio,
  sugarForAbv, toGrams, waterTempForDDT, getLocale, t, tk,
} from "@sotdam/shared";
import { Screen } from "@/components/ui";
import { Details, EstimateTag, PageHead } from "@/components/v3ui";
import { XIcon } from "@/components/Icons";
import { DoughPresetTool, MashPhTool, PrimingTool, StyleTable, SulfiteTool, V4_TOOL_GROUPS, WaterTool } from "./ToolsV4";

// ───────── 공통 조각 ─────────
const num = (s: string) => { const v = Number(s.replace(",", ".")); return s.trim() !== "" && Number.isFinite(v) ? v : null; };
const inCls = "h-12 w-full rounded-[14px] border border-line bg-stone px-3 text-[16px] text-fg outline-none focus:border-fg";

function N({ label, value, set, unit, placeholder }: { label: string; value: string; set: (v: string) => void; unit?: string; placeholder?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[14px] font-bold">{label}</span>
      <span className="flex items-center gap-2">
        <input className={inCls} inputMode="decimal" value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} />
        {unit && <span className="shrink-0 text-[14px] text-muted">{unit}</span>}
      </span>
    </label>
  );
}
function Result({ children, estimate = true }: { children: ReactNode; estimate?: boolean }) {
  return <div role="status" className="mt-4 rounded-[14px] bg-stone px-4 py-3 text-[16px]">{estimate && <EstimateTag className="mb-1" />}<div>{children}</div></div>;
}
function Tool({ id, title, sub, children, formula }: { id: string; title: string; sub: string; children: ReactNode; formula: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="scroll-mt-24 card p-[18px]">
      <h2 id={`${id}-t`} className="text-[20px] font-bold">{title}</h2>
      <p className="text-[14px] text-muted">{sub}</p>
      <div className="mt-4">{children}</div>
      <Details className="mt-4" summary={t("자세히 보기 (공식)")}><div className="space-y-1 text-[14px] text-muted">{formula}</div></Details>
    </section>
  );
}
function safe<T>(fn: () => T): { v?: T; err?: string } {
  try { return { v: fn() }; } catch (e) { return { err: e instanceof Error ? e.message : t("계산할 수 없어요") }; }
}
const r1 = (n: number) => Math.round(n * 10) / 10;

const GROUPS: { label: string; items: [string, string][] }[] = [
  { label: tk("빵"), items: [["bakers", tk("베이커스 %")], ["ddt", tk("반죽 물 온도")], ["bulk", tk("1차 발효 시간")], ["starter", tk("스타터 먹이")], ["dough", tk("반죽 프리셋")]] },
  { label: tk("술"), items: [["abv", tk("비중→도수")], ["hydro", tk("비중계 온도 보정")], ["sugar", tk("잠재 알코올·당")], ["break", tk("당 1/3 분해")], ["nutrient", tk("영양제 나눠 넣기")], ["brew", tk("막걸리 배합")]] },
  { label: tk("김치·장"), items: [["brine", tk("소금물 농도")]] },
  { label: tk("계량"), items: [["measure", tk("계량 변환")]] },
  ...V4_TOOL_GROUPS,
];

export function ToolsClient() {
  return (
    <Screen className="max-w-3xl">
      <PageHead title={t("도구")} soft={t("빵·술·김치에 쓰는")} strong={t("계산 도구")} sub={t("빵·술·김치에 쓰는 계산기예요. 결과는 모두 추정이니 반죽과 병의 상태를 함께 봐요.")} />
      <nav aria-label={t("계산기 목록")} className="mt-5 space-y-2">
        {GROUPS.map((g) => (
          <div key={g.label} className="flex flex-wrap items-center gap-2">
            <span className="w-14 text-[14px] font-bold text-muted">{t(g.label)}</span>
            {g.items.map(([id, l]) => <a key={id} href={`#${id}`} className="inline-flex min-h-12 items-center rounded-[15px] border border-line bg-white px-4 text-[14px] font-medium">{t(l)}</a>)}
          </div>
        ))}
      </nav>
      <div className="mt-6 space-y-4">
        <Bakers /><Ddt /><Bulk /><Starter /><Abv /><Hydro /><Sugar /><Break /><Nutrient /><Brew /><Brine /><Measure />
        <DoughPresetTool /><WaterTool /><MashPhTool /><SulfiteTool /><PrimingTool /><StyleTable />
      </div>
      <p className="mt-8 text-[13px] text-muted">{t("술은 성인만, 판매하려면 주류 제조면허가 필요해요. 집에서 증류하는 방법은 다루지 않아요.")} <Link href="/safety" className="underline">{t("안전 수칙")}</Link></p>
    </Screen>
  );
}

// ───────── 베이커스 % · 스케일 · 수화율 ─────────
type Row = { name: string; grams: string };
function Bakers() {
  const [rows, setRows] = useState<Row[]>([{ name: tk("강력분"), grams: "500" }, { name: tk("물"), grams: "350" }, { name: tk("소금"), grams: "10" }, { name: tk("스타터"), grams: "100" }]);
  const [mode, setMode] = useState<"none" | "dough" | "flour" | "hydration">("none");
  const [target, setTarget] = useState("");
  const items = rows.map((r) => ({ name: r.name.trim(), grams: num(r.grams) ?? 0 })).filter((r) => r.name && r.grams > 0);
  const f = bakersFormula(items);
  const tv = num(target);
  const changed = !f || !tv ? null : mode === "dough" ? scaleFormula(items, { doughG: tv }) : mode === "flour" ? scaleFormula(items, { flourG: tv }) : mode === "hydration" ? changeHydration(items, tv) : null;
  return (
    <Tool id="bakers" title={t("베이커스 %, 스케일, 수화율")} sub={t("밀가루를 100으로 두고 다른 재료 비율을 봐요. 양을 늘리거나 물만 바꿀 수 있어요.")}
      formula={<><p>{t("베이커스 % = 재료 무게 ÷ 밀가루 무게 × 100")}</p><p>{t("수화율 = 물(우유 87%, 달걀 75% 등 물로 환산) ÷ 밀가루 × 100")}</p><p>{t("스타터는 100% 수화로 보고 절반은 밀가루, 절반은 물로 셉니다.")}</p><p>{t("수화율 바꾸기는 첫 번째 ‘물’ 재료만 고칩니다.")}</p></>}>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="flex gap-2">
            <label className="flex-[2]"><span className="sr-only">{t("재료 {n}", { n: i + 1 })}</span><input className={inCls} value={t(r.name)} onChange={(e) => setRows(rows.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} placeholder={t("재료")} /></label>
            <label className="flex-1"><span className="sr-only">{t("무게(g)")}</span><input className={inCls} inputMode="decimal" value={r.grams} onChange={(e) => setRows(rows.map((x, n) => (n === i ? { ...x, grams: e.target.value } : x)))} placeholder="g" /></label>
            <button type="button" aria-label={t("재료 {n} 빼기", { n: i + 1 })} onClick={() => setRows(rows.filter((_, n) => n !== i))} className="flex h-12 w-12 shrink-0 items-center justify-center text-muted"><XIcon size={18} /></button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setRows([...rows, { name: "", grams: "" }])} className="mt-1 min-h-12 text-[15px] font-bold">{t("+ 재료 더하기")}</button>
      {!f ? <Result estimate={false}>{t("밀가루(강력분·중력분·통밀 등) 재료를 넣어 주세요.")}</Result> : (
        <Result>
          <p><b>{t("수화율 {n}%", { n: f.hydrationPct })}</b>, {t("밀가루 {n}g", { n: f.flourG })}, {t("반죽 {n}g", { n: f.totalG })}</p>
          <ul className="mt-1 text-[15px]">{f.lines.map((l, i) => <li key={i}>{t(l.name)} {l.grams}g → <b>{l.pct}%</b></li>)}</ul>
        </Result>
      )}
      {f && (
        <div className="mt-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("바꾸기")}>
            {([["dough", t("반죽 총량으로")], ["flour", t("밀가루 양으로")], ["hydration", t("수화율 바꾸기")]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => { setMode(mode === k ? "none" : k); setTarget(""); }}
                className={`min-h-12 rounded-[14px] px-4 text-[14px] font-medium ${mode === k ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}>{l}</button>
            ))}
          </div>
          {mode !== "none" && (
            <div className="mt-3 max-w-xs"><N label={mode === "hydration" ? t("새 수화율") : mode === "dough" ? t("원하는 반죽 총량") : t("원하는 밀가루 양")} unit={mode === "hydration" ? "%" : "g"} value={target} set={setTarget} /></div>
          )}
          {changed && <Result><ul className="text-[15px]">{changed.map((c, i) => <li key={i}>{t(c.name)} <b>{c.grams}g</b></li>)}</ul></Result>}
        </div>
      )}
    </Tool>
  );
}

function Ddt() {
  const [ddt, setDdt] = useState("26"), [room, setRoom] = useState("24"), [flour, setFlour] = useState("22"), [fric, setFric] = useState("2"), [pre, setPre] = useState("");
  const vals = [num(ddt), num(room), num(flour), num(fric)];
  const p = num(pre);
  const res = vals.every((v) => v !== null) ? waterTempForDDT(vals[0]!, vals[1]!, vals[2]!, vals[3]!, p ?? undefined) : null;
  return (
    <Tool id="ddt" title={t("반죽 물 온도")} sub={t("반죽이 원하는 온도가 되도록 넣을 물 온도를 알려 줘요.")}
      formula={<><p>{t("물 온도 = 희망 반죽 온도 × 3 − 실내 − 밀가루 − 마찰열")}</p><p>{t("사전 반죽(르방 등)이 있으면 ×4에서 그 온도도 뺍니다.")}</p><p>{t("마찰열: 손반죽 약 2℃, 스탠드 믹서 약 11℃")}</p></>}>
      <div className="grid grid-cols-2 gap-3">
        <N label={t("희망 반죽 온도")} unit="℃" value={ddt} set={setDdt} /><N label={t("실내 온도")} unit="℃" value={room} set={setRoom} />
        <N label={t("밀가루 온도")} unit="℃" value={flour} set={setFlour} /><N label={t("마찰열")} unit="℃" value={fric} set={setFric} />
        <N label={t("르방 온도(선택)")} unit="℃" value={pre} set={setPre} />
      </div>
      {res !== null && <Result>{t("물을")} <b>{res}℃</b>{t("로 맞춰요")}{res < 2 ? " " + t("(얼음물을 써요)") : res > 45 ? " " + t("(너무 뜨거우면 효모가 약해져요)") : ""}.</Result>}
    </Tool>
  );
}

function Bulk() {
  const [temp, setTemp] = useState("24"), [st, setSt] = useState("20");
  const tc = num(temp), s = num(st);
  const res = tc !== null && s !== null ? bulkFermentHours(tc, s) : null;
  return (
    <Tool id="bulk" title={t("1차 발효 시간(사워도우)")} sub={t("반죽 온도와 스타터 양으로 대략 걸리는 시간을 봐요.")}
      formula={<><p>{t("기준: 24℃·스타터 20%에서 약 5시간")}</p><p>{t("온도 10℃ 낮아질 때마다 약 2배, 스타터 양의 제곱근에 반비례(경험식)")}</p></>}>
      <div className="grid grid-cols-2 gap-3"><N label={t("반죽 온도")} unit="℃" value={temp} set={setTemp} /><N label={t("스타터 비율")} unit="%" value={st} set={setSt} /></div>
      {res && <Result>{t("약")} <b>{t("{n}시간", { n: res.hours })}</b> {t("({low}~{high}시간). 시간보다 반죽이 50~75% 부풀었는지 보고 끝내요.", { low: res.low, high: res.high })}</Result>}
    </Tool>
  );
}

function Starter() {
  const [keep, setKeep] = useState("50");
  const [ratio, setRatio] = useState<[number, number, number]>([1, 1, 1]);
  const k = num(keep);
  const res = k !== null ? starterFeed(k, ratio) : null;
  return (
    <Tool id="starter" title={t("스타터 먹이")} sub={t("남길 스타터 양과 비율로 가루·물 양을 알려 줘요.")}
      formula={<p>{t("가루 = 스타터 × (가루 비율 ÷ 스타터 비율), 물 = 스타터 × (물 비율 ÷ 스타터 비율)")}</p>}>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("비율")}>
        {([[1, 1, 1], [1, 2, 2], [1, 5, 5]] as [number, number, number][]).map((r) => (
          <button key={r.join(":")} type="button" aria-pressed={ratio.join() === r.join()} onClick={() => setRatio(r)}
            className={`min-h-12 rounded-[14px] px-4 text-[14px] font-medium ${ratio.join() === r.join() ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}>{r.join(":")}</button>
        ))}
      </div>
      <div className="mt-3 max-w-xs"><N label={t("남길 스타터")} unit="g" value={keep} set={setKeep} /></div>
      {res && <Result estimate={false}>{t("스타터")} <b>{res.starterG}g</b> {t("+ 가루")} <b>{res.flourG}g</b> {t("+ 물")} <b>{res.waterG}g</b>{t(". 비율이 클수록 천천히 올라와요.")}</Result>}
    </Tool>
  );
}

function Abv() {
  const [og, setOg] = useState("1.080"), [fg, setFg] = useState("1.010");
  const o = num(og), f = num(fg);
  const res = o !== null && f !== null ? safe(() => ({ abv: abvFromGravity(o, f), drop: sugarDropRatio(o, f) })) : null;
  return (
    <Tool id="abv" title={t("비중 → 도수")} sub={t("처음 비중과 지금 비중으로 알코올 도수를 어림해요.")}
      formula={<><p>{t("도수(%) ≈ (처음 비중 − 나중 비중) × 131.25")}</p><p>{t("단맛이 줄어든 정도 = (처음 − 지금) ÷ (처음 − 1.000)")}</p></>}>
      <div className="grid grid-cols-2 gap-3"><N label={t("처음 비중(OG)")} value={og} set={setOg} /><N label={t("지금 비중(FG)")} value={fg} set={setFg} /></div>
      {res?.err ? <Result estimate={false}>{t(res.err)}</Result> : res?.v && (
        <Result>
          {t("약")} <b>{res.v.abv}%</b>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-white" role="img" aria-label={t("단맛이 {n}% 줄었어요", { n: Math.round(res.v.drop * 100) })}>
            <div className="h-full rounded-full bg-sage" style={{ width: `${res.v.drop * 100}%` }} />
          </div>
          <p className="mt-1 text-[14px] text-muted">{t("단맛이 {n}% 줄었어요", { n: Math.round(res.v.drop * 100) })}</p>
        </Result>
      )}
    </Tool>
  );
}

function Hydro() {
  const [sg, setSg] = useState("1.050"), [c, setC] = useState("28"), [cal, setCal] = useState("20");
  const a = num(sg), b = num(c), d = num(cal);
  const res = a !== null && b !== null && d !== null ? hydrometerCorrection(a, b, d) : null;
  return (
    <Tool id="hydro" title={t("비중계 온도 보정")} sub={t("비중계는 정해진 온도(보통 20℃)에서 맞아요. 다른 온도에서 잰 값을 고쳐요.")}
      formula={<p>{t("보정 비중 = 잰 비중 × (밀도(잰 온도) ÷ 밀도(보정 온도)), 물 밀도 근사 다항식 사용")}</p>}>
      <div className="grid grid-cols-3 gap-3"><N label={t("잰 비중")} value={sg} set={setSg} /><N label={t("잰 온도")} unit="℃" value={c} set={setC} /><N label={t("보정 온도")} unit="℃" value={cal} set={setCal} /></div>
      {res !== null && <Result>{t("고친 비중")} <b>{res.toFixed(4)}</b></Result>}
    </Tool>
  );
}

function Sugar() {
  const [sugar, setSugar] = useState("200"), [vol, setVol] = useState("1"), [target, setTarget] = useState("12"), [have, setHave] = useState("0");
  const s = num(sugar), v = num(vol), tg = num(target), h = num(have) ?? 0;
  return (
    <Tool id="sugar" title={t("잠재 알코올, 목표 도수 당량")} sub={t("넣은 당으로 나올 수 있는 도수, 또는 원하는 도수에 필요한 당을 봐요.")}
      formula={<><p>{t("당 1g → 알코올 약 0.51g, 알코올 밀도 0.789g/ml")}</p><p>{t("잠재 도수(%) = 당(g) ÷ 부피(L) × 0.51 ÷ 0.789 ÷ 10")}</p><p>{t("필요한 당(g) = 목표 도수 × 10 × 0.789 ÷ 0.51 × 부피 − 이미 있는 당")}</p></>}>
      <div className="grid grid-cols-2 gap-3"><N label={t("당")} unit="g" value={sugar} set={setSugar} /><N label={t("전체 부피")} unit="L" value={vol} set={setVol} /></div>
      {s !== null && v ? <Result>{t("끝까지 발효되면 약")} <b>{potentialAbv(s, v)}%</b></Result> : null}
      <div className="mt-4 grid grid-cols-2 gap-3"><N label={t("목표 도수")} unit="%" value={target} set={setTarget} /><N label={t("재료에 이미 있는 당")} unit="g" value={have} set={setHave} /></div>
      {tg !== null && v ? <Result>{t("당")} <b>{sugarForAbv(tg, v, h)}g</b>{t("을 넣어요. 효모가 견디는 도수를 넘지 않게 해요.")}</Result> : null}
    </Tool>
  );
}

function Break() {
  const [og, setOg] = useState("1.100"), [cur, setCur] = useState("1.070"), [fg, setFg] = useState("1.000");
  const o = num(og), c = num(cur), f = num(fg) ?? 1;
  const res = o !== null && c !== null ? sugarBreak(o, c, f) : null;
  return (
    <Tool id="break" title={t("당 1/3 분해 지점")} sub={t("영양제를 나눠 넣을 때 마지막으로 넣는 때를 알려 줘요.")}
      formula={<p>{t("1/3 지점 비중 = 처음 비중 − (처음 비중 − 기대 최종 비중) ÷ 3")}</p>}>
      <div className="grid grid-cols-3 gap-3"><N label={t("처음 비중")} value={og} set={setOg} /><N label={t("지금 비중")} value={cur} set={setCur} /><N label={t("기대 최종 비중")} value={fg} set={setFg} /></div>
      {res && <Result>{t("1/3 지점은")} <b>{res.breakAt.toFixed(3)}</b>, {res.reached ? t("이미 지났어요. 영양제는 이제 그만 넣어요.") : t("아직이에요.")}</Result>}
    </Tool>
  );
}

function Nutrient() {
  const [og, setOg] = useState("1.100"), [vol, setVol] = useState("5");
  const [need, setNeed] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const o = num(og), v = num(vol);
  const res = o !== null && v !== null ? nutrientSchedule(o, v, need) : null;
  return (
    <Tool id="nutrient" title={t("영양제 나눠 넣기(미드·과실주)")} sub={t("효모 영양제 총량을 어림하고 4번에 나눠 넣는 일정을 짜요.")}
      formula={<><p>{t("총량(g) ≈ (처음 비중 − 1) × 1000 × 부피(L) × 효모 요구도(낮음 0.0075, 보통 0.009 ·높음 0.0125)")}</p><p>{t("24·48·72시간과 당 1/3 분해 지점에 똑같이 나눠 넣어요.")}</p></>}>
      <div className="grid grid-cols-2 gap-3"><N label={t("처음 비중")} value={og} set={setOg} /><N label={t("부피")} unit="L" value={vol} set={setVol} /></div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t("효모 요구도")}>
        {([["LOW", t("적게 먹는 효모")], ["MEDIUM", t("보통")], ["HIGH", t("많이 먹는 효모")]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={need === k} onClick={() => setNeed(k)} className={`min-h-12 rounded-[14px] px-4 text-[14px] font-medium ${need === k ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}>{l}</button>
        ))}
      </div>
      {res && (
        <Result>
          {t("총")} <b>{res.totalG}g</b>
          <ul className="mt-1 text-[15px]">{res.additions.map((a) => <li key={a.at}>{t(a.at)}, {a.grams}g</li>)}</ul>
          <p className="mt-1 text-[14px] text-muted">{t("제품 설명서에 적힌 용량을 넘기지 마세요.")}</p>
        </Result>
      )}
    </Tool>
  );
}

function Brew() {
  const [rice, setRice] = useState("2000"), [nuruk, setNuruk] = useState("10"), [water, setWater] = useState("120");
  const [stages, setStages] = useState<1 | 2 | 3>(1);
  const r = num(rice), n = num(nuruk) ?? 10, w = num(water) ?? 120;
  const plan = r ? multiStageBrew(r, stages, n, w) : null;
  const warn = r ? makgeolliRatio(r, n, w).warnings : [];
  return (
    <Tool id="brew" title={t("막걸리 단양·이양·삼양 배합")} sub={t("쌀 총량을 단계별로 나누고 누룩·물 양과 날짜를 짜요.")}
      formula={<><p>{t("쌀 나누기: 이양 1:2, 삼양 1:2:3, 누룩은 밑술에 쌀 총량 × 누룩 %")}</p><p>{t("물 = 그 단계 쌀 × 물 %, 덧술 간격 3~4일, 마지막 덧술 뒤 2~3주에 거르기(흔히 쓰는 기본값)")}</p></>}>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("빚는 방법")}>
        {([1, 2, 3] as const).map((s) => <button key={s} type="button" aria-pressed={stages === s} onClick={() => setStages(s)} className={`min-h-12 rounded-[14px] px-4 text-[14px] font-medium ${stages === s ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}>{[t("단양주"), t("이양주"), t("삼양주")][s - 1]}</button>)}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3"><N label={t("쌀 총량")} unit="g" value={rice} set={setRice} /><N label={t("누룩")} unit="%" value={nuruk} set={setNuruk} /><N label={t("물")} unit="%" value={water} set={setWater} /></div>
      {plan && (
        <Result>
          <ul className="text-[15px]">{plan.steps.map((s) => <li key={s.name}><b>{t("{day}일째 {name}", { day: s.day, name: t(s.name) })}</b>, {t("쌀 {n}g", { n: s.riceG })}{s.nurukG ? ", " + t("누룩 {n}g", { n: s.nurukG }) : ""}, {t("물 {n}g", { n: s.waterG })}</li>)}</ul>
          <p className="mt-1">{t("{day}일째쯤 걸러요, 물 합계 {n}g", { day: plan.strainDay, n: plan.totalWaterG })}</p>
          {warn.map((x) => <p key={x} className="mt-1 text-[14px] font-semibold">{t(x)}</p>)}
        </Result>
      )}
      <p className="mt-3 text-[13px] text-muted">{t("판매하려면 주류 제조면허가 필요해요. 증류는 다루지 않아요.")}</p>
    </Tool>
  );
}

function Brine() {
  const [salt, setSalt] = useState("100"), [water, setWater] = useState("1000"), [pct, setPct] = useState("10"), [w2, setW2] = useState("1000");
  const s = num(salt), w = num(water), p = num(pct), w3 = num(w2);
  return (
    <Tool id="brine" title={t("소금물 농도")} sub={t("김치 절이기·장 담그기에 쓰는 소금물을 맞춰요.")}
      formula={<><p>{t("농도(%) = 소금 ÷ (물 + 소금) × 100")}</p><p>{t("필요한 소금 = 물 × 농도 ÷ (100 − 농도)")}</p></>}>
      <div className="grid grid-cols-2 gap-3"><N label={t("소금")} unit="g" value={salt} set={setSalt} /><N label={t("물")} unit="g" value={water} set={setWater} /></div>
      {s !== null && w !== null && s + w > 0 && <Result estimate={false}>{t("농도")} <b>{brinePercent(s, w)}%</b></Result>}
      <div className="mt-4 grid grid-cols-2 gap-3"><N label={t("원하는 농도")} unit="%" value={pct} set={setPct} /><N label={t("물")} unit="g" value={w2} set={setW2} /></div>
      {p !== null && w3 !== null && p > 0 && p < 100 && <Result estimate={false}>{t("소금")} <b>{saltForBrine(w3, p)}g</b>{t("을 녹여요.")}</Result>}
    </Tool>
  );
}

const UNITS = ["컵", "큰술", "작은술", "ml", "L", "cup", "tbsp", "tsp", "g", "kg"];
/** 계산기가 알아듣는 단위 — 한국어 화면이 아니면 한국어 단위는 빼고 보여 준다(입력은 parseAmount가 그대로 읽음) */
const shownUnits = () => (getLocale() === "ko" ? UNITS : UNITS.filter((u) => !/[가-힣]/.test(u)));
function Measure() {
  const [text, setText] = useState(() => (getLocale() === "ko" ? "1과 1/2컵" : "1.5 cup"));
  const [density, setDensity] = useState("1");
  const parsed = parseAmount(text);
  const g = parsed ? toGrams(parsed.amount, parsed.unit, undefined, num(density) ?? 1) : null;
  return (
    <Tool id="measure" title={t("계량 변환")} sub={t("‘1과 1/2컵’, ‘2큰술’처럼 쓰면 그램으로 바꿔요.")}
      formula={<><p>{t("한국 기준 1컵 200ml, 큰술 15ml, 작은술 5ml (미국 cup 240ml)")}</p><p>{t("그램 = 부피(ml) × 밀도(물 1, 밀가루 약 0.55, 설탕 약 0.85, 기름 약 0.92)")}</p><p>{t("쓸 수 있는 단위: {units}", { units: shownUnits().join(", ") })}</p></>}>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="mb-1 block text-[14px] font-bold">{t("분량")}</span><input className={inCls} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <N label={t("밀도(물=1)")} value={density} set={setDensity} />
      </div>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t("밀도 고르기")}>
        {([[t("물"), "1"], [t("밀가루"), "0.55"], [t("설탕"), "0.85"], [t("기름"), "0.92"], [t("꿀"), "1.4"]] as const).map(([l, d]) => (
          <button key={l} type="button" aria-pressed={density === d} onClick={() => setDensity(d)} className={`min-h-12 rounded-[14px] px-3 text-[14px] font-semibold ${density === d ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}>{l}</button>
        ))}
      </div>
      {!parsed ? <Result estimate={false}>{t("숫자와 단위로 써 주세요. 예: 2큰술, 200ml")}</Result>
        : g === null ? <Result estimate={false}>{t("‘{unit}’ 단위는 그램으로 바꿀 수 없어요.", { unit: t(parsed.unit) })}</Result>
        : <Result>{r1(parsed.amount)}{t(parsed.unit)} ≈ <b>{g}g</b>{HOUSEHOLD_ML[parsed.unit] ? ` (${r1(parsed.amount * HOUSEHOLD_ML[parsed.unit])}ml)` : ""}</Result>}
    </Tool>
  );
}
