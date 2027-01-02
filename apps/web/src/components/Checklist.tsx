import type { ReactNode } from "react";
import { CheckIcon } from "./Icons";

export type CheckState = "done" | "current" | "todo";

/**
 * 진행을 세로 체크리스트로 보여 준다(DESIGN §9).
 * 끝난 단계 olive 체크 · 지금 단계 saffron 점 · 남은 단계 회색.
 */
export function Checklist({ items, dark, className = "", onPick }: {
  items: { key: string | number; label: ReactNode; sub?: ReactNode; state: CheckState }[];
  dark?: boolean; className?: string; onPick?: (index: number) => void;
}) {
  const line = dark ? "bg-cook-line" : "bg-sd-stroke-muted";
  const todo = dark ? "border-cook-line" : "border-sd-stroke-contrast";
  const muted = dark ? "text-cook-muted" : "text-muted";
  return (
    <ol className={`relative ${className}`}>
      {items.map((it, i) => {
        const dot = it.state === "done"
          ? <span className="flex h-6 w-6 items-center justify-center rounded-[9px] bg-olive text-white"><CheckIcon size={14} strokeWidth={3} /></span>
          : it.state === "current"
            ? <span className="flex h-6 w-6 items-center justify-center"><span className="h-3.5 w-3.5 rounded-full bg-saffron" /></span>
            : <span className={`h-6 w-6 rounded-[9px] border-2 ${todo}`} />;
        const body = (
          <>
            <span className="relative flex flex-col items-center self-stretch">
              {dot}
              {i < items.length - 1 && <span aria-hidden className={`mt-1 w-px flex-1 ${line}`} />}
            </span>
            <span className={`flex-1 pb-4 text-left ${it.state === "todo" ? muted : ""}`}>
              <span className={`block text-[15px] leading-6 ${it.state === "current" ? "font-extrabold" : "font-semibold"}`}>{it.label}</span>
              {it.sub && <span className={`block text-[13px] ${muted}`}>{it.sub}</span>}
            </span>
          </>
        );
        return (
          <li key={it.key} aria-current={it.state === "current" ? "step" : undefined}>
            {onPick ? (
              <button type="button" onClick={() => onPick(i)} className="flex min-h-12 w-full gap-3">{body}</button>
            ) : <div className="flex gap-3">{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}
