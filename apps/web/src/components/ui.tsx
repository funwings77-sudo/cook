import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ClockIcon } from "./Icons";
export { IconCircle, TopBar, SearchPill } from "./TopBar";

/**
 * 주요 버튼(DESIGN §10.4): 완전한 알약. accent(기본) = sage 알약 + 오른쪽 잉크색 원형 화살표,
 * accent={false} = 잉크색 알약(같은 화면의 두 번째 주요 버튼).
 */
export function PrimaryButton({ children, href, onClick, accent = true, disabled, type = "button", className = "", large }: {
  children: ReactNode; href?: string; onClick?: () => void; accent?: boolean; disabled?: boolean;
  type?: "button" | "submit"; className?: string; large?: boolean;
}) {
  const tone = accent ? "bg-sage text-on-sage" : "bg-inverse text-inverse-fg";
  const cls = `inline-flex ${large ? "h-16" : "h-14"} w-full items-center justify-between gap-3 rounded-full ${tone} pl-6 pr-2 text-left text-[17px] font-bold shadow-soft transition-opacity disabled:opacity-50 ${className}`;
  const arrow = (
    <span className={`flex ${large ? "h-12 w-12" : "h-11 w-11"} shrink-0 items-center justify-center rounded-full ${accent ? "bg-inverse text-inverse-fg" : "bg-inverse-fg/15 text-inverse-fg"}`}>
      <ArrowRight size={22} />
    </span>
  );
  if (href) return <Link href={href} className={cls}><span>{children}</span>{arrow}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}><span>{children}</span>{arrow}</button>;
}

/** 보조 버튼: 유리 알약 */
export function SecondaryButton({ children, href, onClick, disabled, type = "button", className = "" }: {
  children: ReactNode; href?: string; onClick?: () => void; disabled?: boolean; type?: "button" | "submit"; className?: string;
}) {
  const cls = `glass inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold text-fg disabled:opacity-50 ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}

/** 알약 칩(높이 48). 선택 = 잉크 바탕 흰 글자, 나머지 = 유리. */
export function Chip({ children, selected, onClick, className = "" }: { children: ReactNode; selected?: boolean; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected}
      className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-5 text-[15px] font-semibold transition-colors ${selected ? "bg-inverse text-inverse-fg" : "glass text-fg"} ${className}`}>
      {children}
    </button>
  );
}

/** 링크로 된 알약 칩(바로 가기 줄 등) */
export function ChipLink({ children, href, className = "" }: { children: ReactNode; href: string; className?: string }) {
  return (
    <Link href={href} className={`glass inline-flex min-h-12 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-5 text-[15px] font-semibold text-fg ${className}`}>
      {children}
    </Link>
  );
}

/** 작은 알약(난이도·인분·별점 등) */
export function Tag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`glass inline-flex min-h-8 items-center gap-1 rounded-full px-3 py-0.5 text-[13px] font-semibold ${className}`}>{children}</span>;
}

/** sage 시간 알약 "⏱ 25분" */
export function TimePill({ minutes, className = "" }: { minutes: number; className?: string }) {
  const text = minutes >= 60 ? `${Math.floor(minutes / 60)}시간${minutes % 60 ? ` ${minutes % 60}분` : ""}` : `${minutes}분`;
  return (
    <span className={`inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sage px-3 text-[13px] font-bold text-on-sage ${className}`}>
      <ClockIcon size={15} /> {text}
    </span>
  );
}

/** 두 톤 큰 제목: 첫 줄 muted·보통, 둘째 줄 ink·아주 굵게 */
export function Headline({ soft, strong, as: Tag = "h1", className = "", id }: { soft?: ReactNode; strong: ReactNode; as?: "h1" | "h2"; className?: string; id?: string }) {
  return (
    <Tag id={id} className={`headline ${className}`}>
      {soft && <span className="headline-soft">{soft}</span>}
      <span className="headline-strong">{strong}</span>
    </Tag>
  );
}

/** 화면 바탕: 좌우 18px, 아래는 떠 있는 탭 막대만큼 비운다. */
export function Screen({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <main className={`anim-fade w-full px-[18px] pb-32 pt-3 ${className}`}>{children}</main>;
}

/** 유리 카드 */
export function GlassCard({ children, className = "", as: Tag = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" | "ul" }) {
  return <Tag className={`glass rounded-[28px] p-4 shadow-soft ${className}`}>{children}</Tag>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-end justify-between gap-3">
      <h2 className="text-[19px] font-extrabold tracking-[-0.02em]">{children}</h2>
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
export const inputCls = "h-14 w-full rounded-[22px] border border-line bg-glass-strong px-5 text-[16px] text-fg outline-none placeholder:text-muted focus:border-fg";
