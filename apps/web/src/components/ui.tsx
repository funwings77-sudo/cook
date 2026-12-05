import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "./Icons";

/**
 * 주요 버튼: 잉크색 알약(높이 56~64, 모서리 28) + 오른쪽 사프란 원형 화살표.
 * 사프란은 화면당 1곳이므로, 같은 화면의 다른 버튼은 accent={false}로 쓴다.
 */
export function PrimaryButton({ children, href, onClick, accent = true, disabled, type = "button", className = "", large }: {
  children: ReactNode; href?: string; onClick?: () => void; accent?: boolean; disabled?: boolean;
  type?: "button" | "submit"; className?: string; large?: boolean;
}) {
  const cls = `inline-flex ${large ? "h-16" : "h-14"} w-full items-center justify-between gap-3 rounded-[28px] bg-inverse pl-6 pr-2 text-left text-[17px] font-bold text-inverse-fg transition-opacity disabled:opacity-50 ${className}`;
  const arrow = (
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${accent ? "bg-saffron text-ink" : "bg-inverse-fg/15 text-inverse-fg"}`}>
      <ArrowRight size={22} />
    </span>
  );
  if (href) return <Link href={href} className={cls}><span>{children}</span>{arrow}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}><span>{children}</span>{arrow}</button>;
}

export function SecondaryButton({ children, href, onClick, disabled, type = "button", className = "" }: {
  children: ReactNode; href?: string; onClick?: () => void; disabled?: boolean; type?: "button" | "submit"; className?: string;
}) {
  const cls = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[28px] bg-stone px-5 text-[15px] font-bold text-fg disabled:opacity-50 ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}

export function Chip({ children, selected, onClick, className = "" }: { children: ReactNode; selected?: boolean; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected}
      className={`inline-flex min-h-12 items-center gap-1.5 rounded-[20px] px-4 text-[15px] font-semibold transition-colors ${selected ? "bg-inverse text-inverse-fg" : "bg-stone text-fg"} ${className}`}>
      {children}
    </button>
  );
}

export function Tag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-[20px] bg-stone px-2.5 py-0.5 text-[13px] font-semibold ${className}`}>{children}</span>;
}

export function Screen({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <main className={`anim-fade mx-auto w-full max-w-5xl px-[18px] pb-32 pt-6 md:pb-16 ${className}`}>{children}</main>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-end justify-between gap-3">
      <h2 className="text-lg font-extrabold tracking-[-0.02em]">{children}</h2>
      {action}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-muted">{hint}</span>}
    </label>
  );
}
export const inputCls = "h-14 w-full rounded-[14px] border border-line bg-stone px-4 text-[16px] text-fg outline-none focus:border-fg";
