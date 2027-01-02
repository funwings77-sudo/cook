"use client";

import { useMemo, useState } from "react";
import type { FermentBatch } from "@sotdam/shared";
import { t, tk } from "@sotdam/shared";
import { dateTimeText } from "@/lib/format";

type Series = "gravity" | "tempC" | "ph";
const META: Record<Series, { label: string; unit: string; digits: number }> = {
  gravity: { label: tk("비중"), unit: "", digits: 3 },
  tempC: { label: tk("온도"), unit: "℃", digits: 1 },
  ph: { label: "pH", unit: "", digits: 1 },
};
const W = 600, H = 220, PL = 52, PR = 16, PT = 16, PB = 32;

/** 한 번에 한 가지 값만 그리는 단순한 선 그래프(축 하나). 표 보기와 점 위 설명을 함께 둔다. */
export function BatchChart({ logs, preferGravity }: { logs: FermentBatch["logs"]; preferGravity: boolean }) {
  const available = (Object.keys(META) as Series[]).filter((k) => logs.some((l) => typeof l[k] === "number"));
  const [pick, setPick] = useState<Series | null>(null);
  const series: Series | undefined = pick && available.includes(pick) ? pick : available.includes(preferGravity ? "gravity" : "tempC") ? (preferGravity ? "gravity" : "tempC") : available[0];
  const [hover, setHover] = useState<number | null>(null);

  const pts = useMemo(() => {
    if (!series) return [];
    return logs.filter((l) => typeof l[series] === "number").map((l) => ({ t: new Date(l.at).getTime(), v: l[series] as number, at: l.at }))
      .filter((p) => Number.isFinite(p.t)).sort((a, b) => a.t - b.t);
  }, [logs, series]);

  if (!available.length || !series) return <p className="card p-[18px] text-[15px] text-muted">{t("온도·비중·pH를 적으면 그래프로 보여 줘요.")}</p>;
  const m = META[series];
  const vmin = Math.min(...pts.map((p) => p.v)), vmax = Math.max(...pts.map((p) => p.v));
  const pad = (vmax - vmin) * 0.1 || (series === "gravity" ? 0.005 : 1);
  const lo = vmin - pad, hi = vmax + pad;
  const t0 = pts[0]?.t ?? 0, t1 = pts[pts.length - 1]?.t ?? 1;
  const x = (tm: number) => PL + (t1 === t0 ? (W - PL - PR) / 2 : ((tm - t0) / (t1 - t0)) * (W - PL - PR));
  const y = (v: number) => PT + (1 - (v - lo) / (hi - lo)) * (H - PT - PB);
  const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];
  const fmt = (v: number) => `${v.toFixed(m.digits)}${m.unit}`;
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const first = pts[0], last = pts[pts.length - 1];
  const summary = t("{label} {n}개 기록: 처음 {first}, 마지막 {last}, 가장 낮은 값 {min}, 가장 높은 값 {max}", { label: t(m.label), n: pts.length, first: fmt(first.v), last: fmt(last.v), min: fmt(vmin), max: fmt(vmax) });
  const h = hover !== null ? pts[hover] : null;

  return (
    <div>
      {available.length > 1 && (
        <div className="mb-2 flex gap-2" role="group" aria-label={t("그래프 값 고르기")}>
          {available.map((k) => (
            <button key={k} type="button" aria-pressed={series === k} onClick={() => { setPick(k); setHover(null); }}
              className={`min-h-12 rounded-[14px] px-4 text-[14px] font-semibold ${series === k ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}>{t(META[k].label)}</button>
          ))}
        </div>
      )}
      <div className="relative card p-2 text-fg">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={summary} onMouseLeave={() => setHover(null)}>
          {ticks.map((v, i) => (
            <g key={i}>
              <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
              <text x={PL - 8} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--muted)">{fmt(v)}</text>
            </g>
          ))}
          <text x={PL} y={H - 8} fontSize={12} fill="var(--muted)">{dateTimeText(first.at)}</text>
          {pts.length > 1 && <text x={W - PR} y={H - 8} textAnchor="end" fontSize={12} fill="var(--muted)">{dateTimeText(last.at)}</text>}
          {pts.length > 1 && <path d={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {h && <line x1={x(h.t)} x2={x(h.t)} y1={PT} y2={H - PB} stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" />}
          {pts.map((p, i) => (
            <g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${dateTimeText(p.at)} ${fmt(p.v)}`}>
              <circle cx={x(p.t)} cy={y(p.v)} r={14} fill="transparent" />
              <circle cx={x(p.t)} cy={y(p.v)} r={hover === i ? 6 : 4} fill="currentColor" stroke="var(--paper)" strokeWidth={2} />
            </g>
          ))}
        </svg>
        {h && (
          <div className="pointer-events-none absolute top-2 rounded-[14px] border border-line bg-white px-3 py-1.5 text-[13px]"
            style={{ left: `clamp(8px, calc(${(x(h.t) / W) * 100}% - 60px), calc(100% - 140px))` }}>
            <span className="block text-muted">{dateTimeText(h.at)}</span><b>{t(m.label)} {fmt(h.v)}</b>
          </div>
        )}
      </div>
      <details className="mt-2">
        <summary className="min-h-12 cursor-pointer py-3 text-[14px] font-bold">{t("표로 보기")}</summary>
        <table className="w-full text-left text-[14px]">
          <thead><tr className="text-muted"><th className="py-1 font-semibold">{t("때")}</th><th className="py-1 font-semibold">{t(m.label)}</th></tr></thead>
          <tbody>{pts.map((p, i) => <tr key={i} className="border-t border-line"><td className="py-1">{dateTimeText(p.at)}</td><td className="py-1">{fmt(p.v)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
