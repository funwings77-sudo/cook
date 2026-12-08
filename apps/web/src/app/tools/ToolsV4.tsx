"use client";

import { useState, type ReactNode } from "react";
import type { BatchKind, Minerals } from "@sotdam/shared";
import { FERMENT_STYLES, doughPreset, localized, mashPh, primingSugar, sulfiteDose, t, tk, waterAdjust } from "@sotdam/shared";
import { useAuth } from "@/lib/auth";
import { ALCOHOL_BATCH_KINDS, batchKindLabel } from "@/lib/labels";
import { Chip } from "@/components/ui";
import { Details, EstimateTag } from "@/components/v3ui";

// 기존 도구 화면과 같은 모양의 작은 조각(ToolsClient와 같은 규칙)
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
function Result({ children }: { children: ReactNode }) {
  return <div role="status" className="mt-4 rounded-[14px] bg-stone px-4 py-3 text-[16px]"><EstimateTag className="mb-1" /><div>{children}</div></div>;
}
function Tool({ id, title, sub, children, formula }: { id: string; title: string; sub: string; children: ReactNode; formula: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-[18px] glass p-5">
      <h2 id={`${id}-t`} className="font-serif text-[20px] font-bold">{title}</h2>
      <p className="text-[14px] text-muted">{sub}</p>
      <div className="mt-4">{children}</div>
      <Details className="mt-4" summary={t("자세히 보기 (공식)")}><div className="space-y-1 text-[14px] text-muted">{formula}</div></Details>
    </section>
  );
}

/** 목록 버튼용 */
export const V4_TOOL_GROUPS: { label: string; items: [string, string][] }[] = [
  { label: tk("양조"), items: [["water", tk("물 미네랄 조정")], ["mashph", tk("당화 pH 추정")], ["sulfite", tk("아황산 투입량")], ["priming", tk("병입 탄산 설탕")], ["styles", tk("스타일표")]] },
];

// ───────── 반죽 프리셋 ─────────
const DOUGHS = [["PIZZA", tk("피자")], ["BAGEL", tk("베이글")], ["BAGUETTE", tk("바게트")], ["SHOKUPAN", tk("우유 식빵")]] as const;
export function DoughPresetTool() {
  const [kind, setKind] = useState<(typeof DOUGHS)[number][0]>("PIZZA");
  const [flour, setFlour] = useState("500");
  const f = num(flour);
  const rows = f && f > 0 ? doughPreset(kind, f) : [];
  const total = rows.reduce((n, r) => n + r.grams, 0);
  return (
    <Tool id="dough" title={t("반죽 프리셋")} sub={t("자주 굽는 빵의 기본 배합을 밀가루 양에 맞춰 그램으로 바꿔 줘요.")}
      formula={<><p>{t("베이커스 퍼센트: 밀가루를 100으로 두고 각 재료 비율 × 밀가루 무게 ÷ 100.")}</p><p>{t("가정용 오븐 기준의 일반적인 배합이에요. 밀가루마다 물 흡수가 달라 물은 조금씩 조절해요.")}</p></>}>
      <div className="flex flex-wrap gap-2">
        {DOUGHS.map(([k, l]) => <Chip key={k} selected={kind === k} onClick={() => setKind(k)}>{t(l)}</Chip>)}
      </div>
      <div className="mt-3 max-w-xs"><N label={t("밀가루")} value={flour} set={setFlour} unit="g" /></div>
      {rows.length > 0 && (
        <Result>
          <ul className="space-y-0.5">{rows.map((r) => <li key={r.name} className="flex justify-between gap-3"><span>{t(r.name)}</span><b>{r.grams}g</b></li>)}</ul>
          <p className="mt-2 text-[14px] text-muted">{t("반죽 전체 약 {n}g", { n: Math.round(total) })}</p>
        </Result>
      )}
    </Tool>
  );
}

// ───────── 물 미네랄 조정 ─────────
const ION: [keyof Minerals, string][] = [["ca", tk("칼슘")], ["mg", tk("마그네슘")], ["na", tk("나트륨")], ["so4", tk("황산염")], ["cl", tk("염화물")], ["hco3", tk("탄산수소염")]];
const SALT_LABEL = localized({ gypsum: "석고(황산칼슘)", calciumChloride: "염화칼슘", epsom: "황산마그네슘", tableSalt: "소금(염화나트륨)", bakingSoda: "베이킹소다" } as const);
export function WaterTool() {
  const [src, setSrc] = useState<Record<keyof Minerals, string>>({ ca: "20", mg: "5", na: "10", so4: "15", cl: "15", hco3: "50" });
  const [tgt, setTgt] = useState<Record<keyof Minerals, string>>({ ca: "80", mg: "10", na: "20", so4: "120", cl: "60", hco3: "50" });
  const [vol, setVol] = useState("20");
  const parse = (m: Record<keyof Minerals, string>): Minerals | null => {
    const out = {} as Minerals;
    for (const [k] of ION) { const v = num(m[k]); if (v === null || v < 0) return null; out[k] = v; }
    return out;
  };
  const s = parse(src), tg = parse(tgt), v = num(vol);
  const res = s && tg && v && v > 0 ? waterAdjust(s, tg, v) : null;
  return (
    <Tool id="water" title={t("물 미네랄 조정")} sub={t("쓰는 물을 원하는 물에 가깝게 맞추려면 무엇을 얼마나 넣을지 알려 줘요. 넣기만 할 수 있고 뺄 수는 없어요.")}
      formula={<><p>{t("각 염을 물 1L에 1g 녹였을 때 늘어나는 이온 양(분자량 비율)으로 셈해요.")}</p><p>{t("순서: 베이킹소다(탄산수소염) → 황산마그네슘 → 소금 → 석고·염화칼슘, 칼슘이 모자라면 황산염·염화물 비율에 맞춰 채워요.")}</p><p>{t("수돗물 성분은 지역 수도사업소가 공개하는 수질 정보를 보면 돼요.")}</p></>}>
      <div className="grid gap-4">
        {([[t("지금 물(ppm)"), src, setSrc], [t("원하는 물(ppm)"), tgt, setTgt]] as const).map(([title, m, set]) => (
          <fieldset key={title} className="rounded-[14px] glass p-3">
            <legend className="px-1 text-[14px] font-bold">{title}</legend>
            <div className="grid grid-cols-2 gap-2">
              {ION.map(([k, l]) => <N key={k} label={t(l)} value={m[k]} set={(x) => set({ ...m, [k]: x })} />)}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-3 max-w-xs"><N label={t("물 양")} value={vol} set={setVol} unit="L" /></div>
      {res && (
        <Result>
          <p className="font-bold">{t("넣을 것({n}L 기준)", { n: num(vol) })}</p>
          <ul className="mt-1 space-y-0.5">
            {(Object.keys(SALT_LABEL) as (keyof typeof SALT_LABEL)[]).map((k) => <li key={k} className="flex justify-between gap-3"><span>{SALT_LABEL[k]}</span><b>{res.saltsG[k]}g</b></li>)}
          </ul>
          <p className="mt-3 font-bold">{t("넣은 뒤 예상(ppm)")}</p>
          <p className="text-[14px]">{ION.map(([k, l]) => `${t(l)} ${res.result[k]}`).join(" · ")}</p>
        </Result>
      )}
    </Tool>
  );
}

// ───────── 당화 pH 추정 ─────────
export function MashPhTool() {
  const [alk, setAlk] = useState("50");
  const [ebc, setEbc] = useState("10");
  const [kg, setKg] = useState("5");
  const [l, setL] = useState("15");
  const a = num(alk), e = num(ebc), k = num(kg), w = num(l);
  const ph = a !== null && e !== null && k && w ? mashPh(a, e, k, w) : null;
  return (
    <Tool id="mashph" title={t("당화 pH 추정")} sub={t("물의 알칼리도와 몰트 색으로 당화할 때 pH를 어림해요. 실제 값은 pH 측정지나 측정기로 확인해요.")}
      formula={<><p>{t("pH ≈ 5.75 − 0.0065 × 몰트 평균 색(EBC) + 0.003 × 알칼리도(ppm) × (물 L ÷ 몰트 kg ÷ 3)")}</p><p>{t("단순한 선형 근사라 4.5~6.5 사이로 잘라 보여 줘요. 보통 5.2~5.6이 알맞다고 봐요.")}</p></>}>
      <div className="grid grid-cols-2 gap-3">
        <N label={t("물 알칼리도")} value={alk} set={setAlk} unit="ppm" />
        <N label={t("몰트 평균 색")} value={ebc} set={setEbc} unit="EBC" />
        <N label={t("몰트")} value={kg} set={setKg} unit="kg" />
        <N label={t("당화 물")} value={l} set={setL} unit="L" />
      </div>
      {ph !== null && (
        <Result>
          <p>{t("당화 pH 약")} <b className="text-[20px]">{ph.toFixed(2)}</b> {t("(추정)")}</p>
          <p className="text-[14px] text-muted">{ph < 5.2 ? t("조금 낮아 보여요. 진한 몰트를 줄이거나 알칼리도를 올려 봐요.") : ph > 5.6 ? t("조금 높아 보여요. 알칼리도가 낮은 물을 섞어 봐요.") : t("알맞은 범위로 보여요.")}</p>
        </Result>
      )}
    </Tool>
  );
}

// ───────── 아황산 투입량 ─────────
export function SulfiteTool() {
  const [vol, setVol] = useState("20");
  const [ppm, setPpm] = useState("30");
  const v = num(vol), p = num(ppm);
  const res = v && p !== null ? sulfiteDose(v, p) : null;
  return (
    <Tool id="sulfite" title={t("아황산 투입량")} sub={t("과실주·사이더에 넣을 메타중아황산칼륨 양을 알려 줘요. 아주 적은 양이라 0.01g 저울을 써요.")}
      formula={<><p>{t("g = 술 양(L) × 목표 유리 SO₂(ppm) ÷ 1000 ÷ 0.576")}</p><p>{t("메타중아황산칼륨 무게의 57.6%가 SO₂예요. 산도(pH)가 높을수록 더 많이 필요해요.")}</p></>}>
      <div className="grid grid-cols-2 gap-3">
        <N label={t("술 양")} value={vol} set={setVol} unit="L" />
        <N label={t("목표 유리 SO₂")} value={ppm} set={setPpm} unit="ppm" />
      </div>
      {res && <Result><p>{t("메타중아황산칼륨")} <b className="text-[20px]">{res.kmetaG}g</b></p></Result>}
      <p className="mt-3 text-[13px] text-muted">{t("아황산은 알레르기를 일으킬 수 있어요(식약처 알레르기 표시 대상). 나눠 줄 때는 알려 주세요.")}</p>
    </Tool>
  );
}

// ───────── 병입 탄산 설탕 ─────────
export function PrimingTool() {
  const [vol, setVol] = useState("19");
  const [temp, setTemp] = useState("20");
  const [co2, setCo2] = useState("2.4");
  const v = num(vol), tc = num(temp), c = num(co2);
  const res = v && tc !== null && c ? primingSugar(v, tc, c) : null;
  return (
    <Tool id="priming" title={t("병입 탄산 설탕")} sub={t("병에 넣기 전에 탄산을 만들 백설탕 양을 알려 줘요. 너무 많이 넣으면 병이 터질 수 있어요.")}
      formula={<><p>{t("이미 녹아 있는 CO₂(부피) ≈ 3.0378 − 0.050062·℉ + 0.00026555·℉² (발효가 끝난 술 온도 기준)")}</p><p>{t("설탕(g) ≈ (목표 − 남은 CO₂) × 술 양(L) × 3.84")}</p><p>{t("보통 영국식 에일 1.5~2.0, 일반 맥주 2.2~2.7, 밀맥주·사이더 2.8~3.3부피예요.")}</p></>}>
      <div className="grid grid-cols-3 gap-3">
        <N label={t("술 양")} value={vol} set={setVol} unit="L" />
        <N label={t("술 온도")} value={temp} set={setTemp} unit="℃" />
        <N label={t("목표 탄산")} value={co2} set={setCo2} unit={t("부피")} />
      </div>
      {res && <Result><p>{t("백설탕")} <b className="text-[20px]">{res.sugarG}g</b></p><p className="text-[14px] text-muted">{t("병에 넣을 때는 끓여 식힌 물에 녹여 고르게 섞어요. 탄산이 너무 세지 않게 두꺼운 병을 써요.")}</p></Result>}
      {c !== null && c > 3.5 && <p role="alert" className="mt-3 rounded-[14px] border-l-4 border-tomato bg-stone px-4 py-3 text-[15px] font-semibold">{t("3.5부피가 넘으면 일반 병이 터질 수 있어요. 압력에 견디는 병을 써요.")}</p>}
    </Tool>
  );
}

// ───────── 스타일표(솥담 자체 기준) ─────────
export function StyleTable() {
  const { user } = useAuth();
  const adult = !!user?.adultVerified;
  const kinds = [...new Set(FERMENT_STYLES.map((s) => s.kind))].filter((k) => adult || !ALCOHOL_BATCH_KINDS.includes(k));
  const [kind, setKind] = useState<BatchKind | null>(null);
  const rows = FERMENT_STYLES.filter((s) => (adult || !ALCOHOL_BATCH_KINDS.includes(s.kind)) && (!kind || s.kind === kind));
  const g = (r: [number, number]) => (r[1] === 0 ? "—" : `${r[0].toFixed(3)}–${r[1].toFixed(3)}`);
  return (
    <section id="styles" aria-labelledby="styles-t" className="scroll-mt-24 rounded-[18px] glass p-5">
      <h2 id="styles-t" className="font-serif text-[20px] font-bold">{t("스타일표")} <span className="text-[14px] font-semibold text-muted">{t("솥담 자체 기준")}</span></h2>
      <p className="text-[14px] text-muted">{t("솥담이 직접 정리한 대략의 범위예요. 어떤 심사 기관·단체의 기준도 아니에요. 배치 화면에서 스타일을 고르면 내 기록과 비교해 줘요.")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Chip selected={kind === null} onClick={() => setKind(null)}>{t("모두")}</Chip>
        {kinds.map((k) => <Chip key={k} selected={kind === k} onClick={() => setKind(k)}>{batchKindLabel[k]}</Chip>)}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-[14px]">
          <thead className="text-[13px] text-muted">
            <tr className="border-b border-line"><th className="py-2 pr-3 font-bold">{t("스타일")}</th><th className="py-2 pr-3 font-bold">{t("처음 비중")}</th><th className="py-2 pr-3 font-bold">{t("마지막 비중")}</th><th className="py-2 font-bold">{t("도수")}</th></tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.code} className="border-b border-line align-top">
                <td className="py-3 pr-3"><p className="font-bold">{t(s.name)}</p><p className="text-[13px] text-muted">{batchKindLabel[s.kind]} · {t(s.description)}</p></td>
                <td className="py-3 pr-3 whitespace-nowrap">{g(s.og)}</td>
                <td className="py-3 pr-3 whitespace-nowrap">{g(s.fg)}</td>
                <td className="py-3 whitespace-nowrap">{s.abv[1] === 0 ? "—" : `${s.abv[0]}–${s.abv[1]}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!adult && <p className="mt-3 text-[13px] text-muted">{t("술 스타일은 성인 확인을 한 사람에게만 보여요.")}</p>}
    </section>
  );
}
