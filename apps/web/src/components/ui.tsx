import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, ClockIcon } from "./Icons";
import { t } from "@sotdam/shared";
export { IconCircle, TopBar, SearchPill, Greeting } from "./TopBar";

/**
 * 주요 버튼(DESIGN §12): 주황 채움 + 흰 굵은 글자, 모서리 16, 높이 56(large 64). 화면당 1~2곳만.
 * accent={false} = 면 색 버튼(같은 화면의 두 번째 주요 버튼).
 */
export function PrimaryButton({ children, href, onClick, accent = true, disabled, type = "button", className = "", large }: {
  children: ReactNode; href?: string; onClick?: () => void; accent?: boolean; disabled?: boolean;
  type?: "button" | "submit"; className?: string; large?: boolean;
}) {
  const tone = accent ? "bg-sage text-on-sage" : "glass text-fg";
  const cls = `inline-flex ${large ? "h-16" : "h-14"} w-full items-center justify-center gap-2 rounded-[16px] ${tone} px-6 text-center text-[17px] font-bold shadow-soft transition-opacity disabled:opacity-50 ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}

/** 보조 버튼: 테두리 알약 */
export function SecondaryButton({ children, href, onClick, disabled, type = "button", className = "" }: {
  children: ReactNode; href?: string; onClick?: () => void; disabled?: boolean; type?: "button" | "submit"; className?: string;
}) {
  const cls = `glass inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold text-fg disabled:opacity-50 ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}

/**
 * 분류 칩(DESIGN §12.2): 보이는 높이 36 알약, 터치 칸 48. 선택 = 주황 채움 흰 글자, 나머지 = 투명 + 테두리 + muted 글자.
 * icon: 작은 그림문자.
 */
export function Chip({ children, selected, onClick, className = "", icon }: { children: ReactNode; selected?: boolean; onClick?: () => void; className?: string; icon?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className={`group inline-flex min-h-12 shrink-0 items-center ${className}`}>
      <span className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-[14px] font-semibold transition-colors ${selected ? "border-sage bg-sage text-on-sage" : "border-line text-muted group-hover:text-fg"}`}>
        {icon && <span aria-hidden className="text-[15px] leading-none">{icon}</span>}
        {children}
      </span>
    </button>
  );
}

/** 링크로 된 알약 칩(바로 가기 줄 등) */
export function ChipLink({ children, href, className = "", icon }: { children: ReactNode; href: string; className?: string; icon?: ReactNode }) {
  return (
    <Link href={href} className={`group inline-flex min-h-12 shrink-0 items-center ${className}`}>
      <span className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-4 text-[14px] font-semibold text-fg group-hover:border-sage">
        {icon && <span aria-hidden className="text-[15px] leading-none">{icon}</span>}
        {children}
      </span>
    </Link>
  );
}

/** 작은 알약(난이도·인분·별점 등) */
export function Tag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`glass inline-flex min-h-8 items-center gap-1 rounded-full px-3 py-0.5 text-[13px] font-semibold ${className}`}>{children}</span>;
}

/** 시간 배지 "⏱ 25분"(DESIGN §12): 주황 옅은 바탕 + 주황 테두리·글자. soft={false}면 사진 위 어두운 반투명. */
export function TimePill({ minutes, className = "", soft = true }: { minutes: number; className?: string; soft?: boolean }) {
  const text = minutes >= 60 ? (minutes % 60 ? t("{h}시간 {m}분", { h: Math.floor(minutes / 60), m: minutes % 60 }) : t("{h}시간", { h: Math.floor(minutes / 60) })) : t("{m}분", { m: minutes });
  return (
    <span className={`${soft ? "accent-soft bg-[#2a1a10]/80 backdrop-blur" : "on-photo"} inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold ${className}`}>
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

/** 면 카드(예전 이름 GlassCard) */
export function GlassCard({ children, className = "", as: Tag = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" | "ul" }) {
  return <Tag className={`glass rounded-[18px] p-4 ${className}`}>{children}</Tag>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-7 flex items-center justify-between gap-3">
      <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">{children}</h2>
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
export const inputCls = "h-14 w-full rounded-[16px] border border-line bg-glass px-5 text-[16px] text-fg outline-none placeholder:text-muted focus:border-sage";

/** 섹션 오른쪽 "더보기 ›"(muted) */
export function MoreLink({ href, children = t("더보기") }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-12 items-center gap-0.5 pl-3 text-[14px] font-semibold text-muted hover:text-fg">
      {children} <ChevronRight size={16} />
    </Link>
  );
}

/** 주황 체크박스(보이는 크기 22, 터치 48은 감싸는 줄이 맡는다) */
export function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] border-2 ${checked ? "border-sage bg-sage text-on-sage" : "border-[#6b5d54]"}`}>
      {checked && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
    </span>
  );
}
