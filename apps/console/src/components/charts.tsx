"use client";
import { won } from "@sotdam/shared";

export type Segment = { key: string; label: string; value: number; color: string };

/** 한 줄 누적 막대 + 범례. 색만으로 구분하지 않도록 범례에 이름·금액·비율을 함께 쓴다. */
export function StackedBar({ segments, total, height = 18, format = won }: { segments: Segment[]; total?: number; height?: number; format?: (n: number) => string }) {
  const positive = segments.filter((s) => s.value > 0);
  const sum = total ?? positive.reduce((a, s) => a + s.value, 0);
  const label = positive.map((s) => `${s.label} ${format(s.value)}`).join(", ");
  return (
    <div>
      <svg role="img" aria-label={`구성: ${label || "없음"}`} width="100%" height={height} className="block overflow-hidden rounded-full bg-stone">
        {(() => {
          let x = 0;
          return positive.map((s) => {
            const w = sum > 0 ? (s.value / sum) * 100 : 0;
            const r = <rect key={s.key} x={`${x}%`} y={0} width={`${w}%`} height={height} fill={s.color}><title>{`${s.label}: ${format(s.value)}`}</title></rect>;
            x += w;
            return r;
          });
        })()}
      </svg>
      <ul className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-3 shrink-0 rounded-[4px] border border-ink/10" style={{ background: s.color }} aria-hidden />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="shrink-0 tabular-nums text-muted">
              <b className="font-semibold text-ink">{format(s.value)}</b>
              {sum > 0 && s.value > 0 && <span className="ml-1.5">{((s.value / sum) * 100).toFixed(1)}%</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 가로 막대(값 하나). */
export function Bar({ value, max, color = "#1f3a2e", label, height = 10 }: { value: number; max: number; color?: string; label: string; height?: number }) {
  const w = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <svg role="img" aria-label={label} width="100%" height={height} className="block rounded-full bg-stone">
      <rect x={0} y={0} width={`${w}%`} height={height} rx={height / 2} fill={color} />
    </svg>
  );
}

/** 두 값 비교 막대(예: 총액 vs 플랫폼 순수익). */
export function PairBar({ a, b, max, aLabel, bLabel }: { a: number; b: number; max: number; aLabel: string; bLabel: string }) {
  const wa = max > 0 ? (Math.max(0, a) / max) * 100 : 0;
  const wb = max > 0 ? (Math.max(0, b) / max) * 100 : 0;
  return (
    <svg role="img" aria-label={`${aLabel} ${won(a)}, ${bLabel} ${won(b)}`} width="100%" height={18} className="block">
      <rect x={0} y={0} width="100%" height={8} rx={4} fill="#f2f0eb" />
      <rect x={0} y={0} width={`${wa}%`} height={8} rx={4} fill="#cfc8b8" />
      <rect x={0} y={10} width="100%" height={8} rx={4} fill="#f2f0eb" />
      <rect x={0} y={10} width={`${wb}%`} height={8} rx={4} fill="#1f3a2e" />
    </svg>
  );
}

/** 작은 추이선. */
export function Sparkline({ values, width = 120, height = 32, label }: { values: number[]; width?: number; height?: number; label: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - 2 - ((v - min) / span) * (height - 4)}`).join(" ");
  return (
    <svg role="img" aria-label={label} width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polyline points={pts} fill="none" stroke="#1f3a2e" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 날짜별 세로 막대(한 계열). 얇은 막대 · 위쪽만 둥글게 · 막대 사이 2px 이상 틈 · 막대마다 마우스를 올리면 값.
 * 색만으로 뜻을 전하지 않도록 제목·표(따로)와 함께 쓴다.
 */
export function DailyBars({ data, label, format = (n: number) => n.toLocaleString("ko-KR"), height = 140, color = "#1f3a2e" }: {
  data: { date: string; value: number }[]; label: string; format?: (n: number) => string; height?: number; color?: string;
}) {
  if (data.length === 0) return null;
  const max = Math.max(1, ...data.map((d) => d.value));
  const W = 100 / data.length;
  const gap = data.length > 40 ? 0.15 : 0.3; // 막대 폭 대비 틈
  const pad = 16; // 위쪽 여백(최댓값 표시)
  const short = (iso: string) => { const p = iso.slice(5, 10).split("-"); return p.length === 2 ? `${Number(p[0])}/${Number(p[1])}` : iso; };
  const peak = data.reduce((a, d) => (d.value > a.value ? d : a), data[0]);
  return (
    <figure className="m-0">
      <div className="relative" style={{ height }}>
        <svg role="img" aria-label={`${label}: 최고 ${short(peak.date)} ${format(peak.value)}`} width="100%" height={height} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="block overflow-visible">
          <line x1={0} x2={100} y1={height - 0.5} y2={height - 0.5} stroke="#e6e5e0" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {data.map((d, i) => {
            const h = d.value > 0 ? Math.max(2, ((height - pad) * d.value) / max) : 0;
            const x = i * W + (W * gap) / 2;
            return (
              <g key={d.date}>
                <rect x={i * W} y={0} width={W} height={height} fill="transparent"><title>{`${short(d.date)} · ${format(d.value)}`}</title></rect>
                {h > 0 && <rect x={x} y={height - h} width={W * (1 - gap)} height={h} fill={color} rx={0.6} pointerEvents="none" />}
              </g>
            );
          })}
        </svg>
        <span className="pointer-events-none absolute right-0 top-0 text-[12px] tabular-nums text-muted">최고 {format(max)}</span>
      </div>
      <div className="mt-1 flex justify-between text-[12px] tabular-nums text-muted" aria-hidden>
        <span>{short(data[0].date)}</span>
        {data.length > 2 && <span>{short(data[Math.floor(data.length / 2)].date)}</span>}
        <span>{short(data[data.length - 1].date)}</span>
      </div>
    </figure>
  );
}

/** 단계별 깔때기(가로 막대, 한 색). 각 단계에 값과 앞 단계 대비 비율을 글자로 함께 쓴다. */
export function Funnel({ steps, color = "#1f3a2e" }: { steps: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].value : undefined;
        const rate = prev && prev > 0 ? `${((s.value / prev) * 100).toFixed(1).replace(/\.0$/, "")}%` : undefined;
        return (
          <li key={s.label}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
              <span className="font-semibold">{i + 1}. {s.label}</span>
              <span className="tabular-nums"><b>{s.value.toLocaleString("ko-KR")}</b>{rate && <span className="ml-2 text-muted">앞 단계의 {rate}</span>}</span>
            </div>
            <Bar value={s.value} max={max} color={color} height={14} label={`${s.label} ${s.value.toLocaleString("ko-KR")}${rate ? `, 앞 단계의 ${rate}` : ""}`} />
          </li>
        );
      })}
    </ol>
  );
}
