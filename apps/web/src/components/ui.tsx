import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, ClockIcon } from "./Icons";
import { t } from "@sotdam/shared";
export { IconCircle, TopBar, SearchPill, Greeting } from "./TopBar";

/*
 * 버튼 체계(DESIGN §13.5): 종류(variant) × 크기(size). 값은 packages/shared/src/tokens.ts 의 sdButton·sdColor.
 * - brandSolid  : 지금 눌러야 할 한 곳(주황). 화면당 1곳
 * - neutralSolid: 밝은 반전 — 같은 화면의 두 번째 주요 버튼
 * - neutralWeak : 대부분의 보조 행동(면 색)
 * - brandOutline / neutralOutline : 테두리만. Solid 와 한 줄에 섞지 않는다
 * - ghost       : 글자만
 * 크기: xsmall 32 · small 40 · medium 48 · large 56 · xlarge 64. 48보다 작은 것은 터치 칸을 48로 넓힌다.
 */
export type ButtonVariant = "brandSolid" | "neutralSolid" | "neutralWeak" | "brandOutline" | "neutralOutline" | "ghost";
export type ButtonSize = "xsmall" | "small" | "medium" | "large" | "xlarge";

const variantCls: Record<ButtonVariant, string> = {
  brandSolid: "bg-sd-brand-solid text-sd-fg-on-brand hover:bg-[var(--sd-color-bg-brand-solid-pressed)] active:bg-[var(--sd-color-bg-brand-solid-pressed)]",
  neutralSolid: "bg-sd-neutral-solid text-sd-fg-on-neutral hover:bg-[var(--sd-color-bg-neutral-solid-pressed)] active:bg-[var(--sd-color-bg-neutral-solid-pressed)]",
  neutralWeak: "border border-sd-stroke bg-sd-floating text-sd-fg hover:bg-sd-neutral-weak active:bg-sd-neutral-weak",
  brandOutline: "border border-sd-stroke-brand text-sd-fg-brand hover:bg-sd-brand-weak active:bg-sd-brand-weak",
  neutralOutline: "border border-sd-stroke-muted text-sd-fg hover:bg-[var(--sd-color-bg-transparent-pressed)] active:bg-[var(--sd-color-bg-transparent-pressed)]",
  ghost: "text-sd-fg hover:bg-[var(--sd-color-bg-transparent-pressed)] active:bg-[var(--sd-color-bg-transparent-pressed)]",
};
const sizeCls: Record<ButtonSize, string> = {
  xsmall: "sd-press-sm h-8 gap-1 rounded-full px-3.5 text-t3",
  small: "sd-press-sm h-10 gap-1 rounded-full px-4 text-t4",
  medium: "sd-press h-12 gap-1.5 rounded-full px-5 text-t5",
  large: "sd-press h-14 gap-2 rounded-full px-6 text-t6",
  xlarge: "sd-press h-16 gap-2 rounded-full px-6 text-t6",
};
/** 보이는 높이가 48보다 작은 버튼은 바깥에 투명한 터치 칸(48)을 둔다 */
const needsHitArea = (s: ButtonSize) => s === "xsmall" || s === "small";

export function buttonCls(variant: ButtonVariant = "neutralWeak", size: ButtonSize = "medium", extra = "") {
  return `inline-flex items-center justify-center whitespace-nowrap text-center font-bold disabled:bg-sd-disabled disabled:text-sd-fg-disabled disabled:border-transparent aria-disabled:pointer-events-none aria-disabled:opacity-50 ${variantCls[variant]} ${sizeCls[size]} ${extra}`;
}

export function ActionButton({ children, href, onClick, variant = "neutralWeak", size = "medium", disabled, loading, type = "button", className = "", label, full }: {
  children: ReactNode; href?: string; onClick?: () => void; variant?: ButtonVariant; size?: ButtonSize; disabled?: boolean; loading?: boolean;
  type?: "button" | "submit"; className?: string; label?: string; full?: boolean;
}) {
  const inner = loading ? <><Spinner />{children}</> : children;
  const cls = buttonCls(variant, size, `${full ? "w-full" : ""} ${needsHitArea(size) ? "" : className}`);
  const el = href && !disabled
    ? <Link href={href} className={cls} aria-label={label}>{inner}</Link>
    : <button type={type} onClick={onClick} disabled={disabled || loading} aria-busy={loading || undefined} aria-label={label} className={cls}>{inner}</button>;
  if (!needsHitArea(size)) return el;
  return <span className={`inline-flex min-h-12 items-center ${full ? "w-full" : ""} ${className}`}>{el}</span>;
}

/** 버튼 안 돌아가는 원(불러오는 중) */
export function Spinner({ size = 16 }: { size?: number }) {
  return <span aria-hidden className="inline-block animate-spin rounded-full border-2 border-current border-r-transparent" style={{ width: size, height: size }} />;
}

/**
 * 주요 버튼: brandSolid large(56, xlarge 64), 알약 모양(DESIGN §18). 화면당 1~2곳만.
 * accent={false} = 같은 화면의 두 번째 주요 버튼(neutralWeak).
 */
export function PrimaryButton({ children, href, onClick, accent = true, disabled, type = "button", className = "", large }: {
  children: ReactNode; href?: string; onClick?: () => void; accent?: boolean; disabled?: boolean;
  type?: "button" | "submit"; className?: string; large?: boolean;
}) {
  return (
    <ActionButton href={href} onClick={onClick} disabled={disabled} type={type} full
      variant={accent ? "brandSolid" : "neutralWeak"} size={large ? "xlarge" : "large"} className={`text-[17px] shadow-s2 ${className}`}>
      {children}
    </ActionButton>
  );
}

/** 보조 버튼: neutralWeak medium(48) 알약 */
export function SecondaryButton({ children, href, onClick, disabled, type = "button", className = "" }: {
  children: ReactNode; href?: string; onClick?: () => void; disabled?: boolean; type?: "button" | "submit"; className?: string;
}) {
  return <ActionButton href={href} onClick={onClick} disabled={disabled} type={type} variant="neutralWeak" size="medium" className={`text-[15px] ${className}`}>{children}</ActionButton>;
}

/**
 * 분류 칩(DESIGN §12.2·§13.6): 보이는 높이 36 알약, 터치 칸 48. 선택 = 주황 채움 흰 글자, 나머지 = 투명 + 테두리 + muted 글자.
 * 누르면 안쪽 알약만 0.95로 줄어든다.
 */
const chipCls = (selected?: boolean) =>
  // v9(DESIGN §18): 고른 칩 = 호박 노랑 채움 + 짙은 갈색 글자, 나머지 = 먹색 면 + 옅은 테두리 + 크림 글자
  `sd-press-inner inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-t4 font-semibold ${selected ? "border-transparent bg-sd-brand-solid text-sd-fg-on-brand" : "border-sd-stroke bg-[var(--sd-color-bg-neutral-weak)] text-sd-fg-muted group-hover:bg-[var(--sd-color-bg-neutral-weak-pressed)]"}`;

export function Chip({ children, selected, onClick, className = "", icon }: { children: ReactNode; selected?: boolean; onClick?: () => void; className?: string; icon?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className={`group inline-flex min-h-12 shrink-0 items-center ${className}`}>
      <span className={chipCls(selected)}>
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
      <span className={`${chipCls(false)} !text-sd-fg group-hover:border-sd-stroke-brand`}>
        {icon && <span aria-hidden className="text-[15px] leading-none">{icon}</span>}
        {children}
      </span>
    </Link>
  );
}

/**
 * 섹션 사이 굵은 띠(DESIGN §14.1): 화면 폭 끝까지 8px, 바깥 바탕색. 카드 대신 이 띠로 묶음을 나눈다.
 */
export function SectionBand({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`-mx-5 my-2 h-2 bg-[var(--sd-color-bg-layer-basement)] ${className}`} />;
}

/** 묶음 메뉴(DESIGN §14.4): 머리글(굵게) + 아이콘·이름 줄(높이 52, 카드 없음). 오른쪽에 숫자·배지를 둘 수 있다 */
export function MenuList({ title, items }: { title?: string; items: { href: string; icon: ReactNode; label: string; right?: ReactNode }[] }) {
  return (
    <section aria-label={title} className="py-3">
      {title && <h2 className="pb-1 pt-1 text-t5 font-bold">{title}</h2>}
      <ul>
        {items.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="sd-press -mx-2 flex min-h-[52px] items-center gap-3.5 rounded-r3 px-2 text-t5 hover:bg-[var(--sd-color-bg-transparent-pressed)]">
              <span aria-hidden className="flex w-6 justify-center text-[19px] leading-none">{l.icon}</span>
              <span className="min-w-0 flex-1 truncate">{l.label}</span>
              {l.right}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 바로가기 원 3~4개(DESIGN §14.4): 주황 옅은 원(56) 안 그림 + 아래 이름 */
export function ShortcutRow({ items }: { items: { href: string; icon: ReactNode; label: string }[] }) {
  return (
    <ul className="grid py-3" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((s) => (
        <li key={s.href}>
          <Link href={s.href} className="group flex flex-col items-center gap-2 py-1 text-t3 font-medium text-sd-fg">
            <span aria-hidden className="sd-press-inner flex h-14 w-14 items-center justify-center rounded-full bg-sd-brand-weak text-[24px] text-sd-fg-brand">{s.icon}</span>
            {s.label}
          </Link>
        </li>
      ))}
    </ul>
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
    <span className={`${soft ? "accent-soft bg-[#2a2210]/80 backdrop-blur" : "on-photo"} inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold ${className}`}>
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
  return <main className={`anim-fade w-full px-5 pb-32 pt-3 ${className}`}>{children}</main>;
}

/** 면 카드(예전 이름 GlassCard) */
export function GlassCard({ children, className = "", as: Tag = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" | "ul" }) {
  return <Tag className={`glass rounded-[24px] p-4 ${className}`}>{children}</Tag>;
}

/** 섹션 제목(DESIGN §18): 넉넉한 여백 + 제목 글꼴, 오른쪽 '더보기'. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="sd-text-section">{children}</h2>
        {action}
      </div>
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
export const inputCls = "h-14 w-full rounded-full border border-line bg-[var(--sd-color-bg-neutral-weak)] px-5 text-[16px] text-fg outline-none placeholder:text-muted focus:border-sage";

/** 섹션 오른쪽 "더보기 ›"(muted) */
export function MoreLink({ href, children = t("더보기") }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="sd-press-sm inline-flex min-h-12 items-center gap-0.5 pl-3 text-t3 font-semibold text-sd-fg-muted hover:text-sd-fg">
      {children} <ChevronRight size={16} />
    </Link>
  );
}

/** 주황 체크박스(보이는 크기 22, 터치 48은 감싸는 줄이 맡는다) */
export function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] border-2 transition-colors duration-150 ${checked ? "border-sd-stroke-brand bg-sd-brand-solid text-sd-fg-on-brand" : "border-sd-stroke-contrast"}`}>
      {checked && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}
    </span>
  );
}
