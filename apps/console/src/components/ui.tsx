"use client";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function PageHeader({ title, desc, actions }: { title: string; desc?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-serif text-[24px] font-bold tracking-[-0.03em] text-ink">{title}</h1>
        {desc && <p className="mt-1 max-w-3xl text-[14px] leading-relaxed text-muted">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, desc, actions, children, className, pad = true }: {
  title?: React.ReactNode; desc?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={cx("rounded-[18px] border border-line bg-white", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            {title && <h2 className="text-[15px] font-bold text-ink">{title}</h2>}
            {desc && <p className="mt-0.5 text-[12px] text-muted">{desc}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

type Variant = "primary" | "dark" | "ghost" | "danger" | "outline";
const VARIANT: Record<Variant, string> = {
  // 사프란 = 화면에서 지금 눌러야 할 한 곳
  primary: "bg-saffron text-ink hover:bg-saffron-deep",
  dark: "bg-ink text-white hover:bg-olive",
  outline: "border border-line bg-white text-ink hover:bg-stone",
  ghost: "text-ink hover:bg-stone",
  // 토마토 = 위험·되돌릴 수 없는 일에만
  // 되돌릴 수 없는 동작: tomato는 안전 안내 전용이라 쓰지 않고, 굵은 잉크 테두리 + 확인 카드로 구분(DESIGN.md 2·9장)
  danger: "border-2 border-ink bg-white text-ink hover:bg-stone",
};

export function Button({ variant = "outline", size = "md", busy, className, children, ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive",
        size === "sm" && "min-h-8 px-3 text-[13px]",
        size === "md" && "px-4 py-2 text-[14px]",
        size === "lg" && "min-h-12 px-6 text-[15px]",
        VARIANT[variant],
        className,
      )}
    >
      {busy && <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = "outline", children, className }: { href: string; variant?: Variant; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx("inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold transition", VARIANT[variant], className)}>
      {children}
    </Link>
  );
}

export type Tone = "neutral" | "olive" | "saffron" | "tomato" | "ink" | "sage";
const TONE: Record<Tone, string> = {
  neutral: "bg-stone text-muted border-line",
  olive: "bg-olive text-white border-olive",
  sage: "bg-sage text-olive border-sage",
  saffron: "bg-butter text-ink border-butter",
  tomato: "bg-tomato-soft text-tomato border-tomato/30",
  ink: "bg-ink text-white border-ink",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-semibold", TONE[tone], className)}>{children}</span>;
}

export function Field({ label, help, error, children, className, htmlFor }: {
  label: React.ReactNode; help?: React.ReactNode; error?: string; children: React.ReactNode; className?: string; htmlFor?: string;
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="mt-1 text-[12px] font-semibold text-tomato" role="alert">{error}</p> : help ? <p className="help">{help}</p> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, desc, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; desc?: React.ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50", checked ? "bg-olive" : "bg-cream")}
      >
        <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-[14px] font-semibold">{label}</span>
        {desc && <span className="mt-0.5 block text-[12px] leading-relaxed text-muted">{desc}</span>}
      </label>
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "olive" }) {
  return (
    <div className={cx("rounded-[16px] border p-4", tone === "olive" ? "border-olive bg-olive text-white" : "border-line bg-white")}>
      <div className={cx("text-[12px] font-semibold", tone === "olive" ? "text-white/75" : "text-muted")}>{label}</div>
      <div className="mt-1 text-[22px] font-extrabold tracking-[-0.03em] tabular-nums">{value}</div>
      {sub && <div className={cx("mt-0.5 text-[12px]", tone === "olive" ? "text-white/75" : "text-muted")}>{sub}</div>}
    </div>
  );
}

export function Loading({ rows = 4, label = "불러오는 중" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-2">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-10" style={{ opacity: 1 - i * 0.15 }} />)}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="fade-in flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white px-4 py-4">
      <div>
        <p className="text-[14px] font-bold">불러오지 못했어요</p>
        <p className="mt-0.5 text-[13px] text-muted">{message}</p>
      </div>
      {onRetry && <Button size="sm" variant="dark" onClick={onRetry}>다시 시도</Button>}
    </div>
  );
}

export function Empty({ title, desc, action }: { title: string; desc?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="fade-in rounded-[14px] border border-dashed border-line px-4 py-12 text-center">
      <p className="text-[15px] font-bold">{title}</p>
      {desc && <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-muted">{desc}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** 로딩/오류/빈 상태를 한 번에 처리. */
export function Async<T>({ state, empty, rows, children }: {
  state: { data: T | undefined; error?: string; loading: boolean; reload: () => void };
  empty?: (d: T) => React.ReactNode | null;
  rows?: number;
  children: (d: T) => React.ReactNode;
}) {
  if (state.loading && state.data === undefined) return <Loading rows={rows} />;
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />;
  if (state.data === undefined) return <Loading rows={rows} />;
  const e = empty?.(state.data);
  if (e) return <>{e}</>;
  return <>{children(state.data)}</>;
}

export function Notice({ tone = "neutral", title, children }: { tone?: "neutral" | "danger" | "ok" | "info"; title?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx(
        "rounded-[14px] border px-4 py-3 text-[13px] leading-relaxed",
        tone === "danger" && "border-tomato/40 bg-tomato-soft text-ink",
        tone === "ok" && "border-sage bg-sage text-olive",
        tone === "info" && "border-butter bg-butter/50 text-ink",
        tone === "neutral" && "border-line bg-white text-ink",
      )}
    >
      {title && <p className={cx("font-bold", tone === "danger" && "text-tomato")}>{title}</p>}
      {children && <div className={title ? "mt-0.5" : ""}>{children}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={cx("m-auto w-[calc(100%-24px)] rounded-[22px] border border-line bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/40", wide ? "max-w-3xl" : "max-w-lg")}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <header className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-[17px] font-bold">{title}</h2>
            <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted hover:bg-stone" aria-label="닫기">✕</button>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

/**
 * §9 되돌릴 수 없는 일은 확인 카드로: "무엇이 일어나는지"(effects)를 한 장에 설명하고 확인 버튼 1개 + 취소.
 */
export function ConfirmDialog({ open, title, children, confirmLabel = "확인", danger, busy, onConfirm, onClose, error, effects, confirmDisabled }: {
  open: boolean; title: string; children?: React.ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onClose: () => void; error?: string; effects?: React.ReactNode[]; confirmDisabled?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>취소</Button>
        <Button variant={danger ? "danger" : "dark"} size="lg" onClick={onConfirm} busy={busy} disabled={confirmDisabled}>{confirmLabel}</Button>
      </>}
    >
      <div className="space-y-3 text-[14px] leading-relaxed">
        {children}
        {effects && effects.length > 0 && (
          <div className="rounded-[14px] border border-line p-4">
            <p className="text-[13px] font-bold">누르면 이렇게 돼요</p>
            <ul className="mt-2 space-y-1.5 text-[13px]">
              {effects.map((e, i) => (
                <li key={i} className="flex gap-2"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ink/60" aria-hidden /><span>{e}</span></li>
              ))}
            </ul>
          </div>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </Modal>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">{children}</div>;
}

export function Pager({ page, size, total, onPage, base = 0 }: { page: number; size: number; total: number; onPage: (p: number) => void; base?: 0 | 1 }) {
  const pages = Math.max(1, Math.ceil(total / Math.max(1, size)));
  const idx = page - base; // 0부터
  return (
    <nav className="mt-3 flex items-center justify-between gap-2 text-[13px] text-muted" aria-label="페이지">
      <span>총 {total.toLocaleString("ko-KR")}건 · {idx + 1}/{pages} 페이지</span>
      <div className="flex gap-1">
        <Button size="sm" variant="outline" disabled={idx <= 0} onClick={() => onPage(page - 1)}>이전</Button>
        <Button size="sm" variant="outline" disabled={idx + 1 >= pages} onClick={() => onPage(page + 1)}>다음</Button>
      </div>
    </nav>
  );
}

export function MonthPicker({ value, onChange, max }: { value: string; onChange: (m: string) => void; max?: string }) {
  const shift = (d: number) => {
    const [y, m] = value.split("-").map(Number);
    const dt = new Date(y, m - 1 + d, 1);
    const next = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    if (max && next > max) return;
    onChange(next);
  };
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white p-1">
      <button type="button" onClick={() => shift(-1)} className="rounded-full px-2.5 py-1 text-[14px] hover:bg-stone" aria-label="이전 달">‹</button>
      <input
        type="month"
        value={value}
        max={max}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="rounded-full bg-transparent px-1 text-[14px] font-semibold tabular-nums outline-none"
        aria-label="조회 월"
      />
      <button type="button" onClick={() => shift(1)} disabled={!!max && value >= max} className="rounded-full px-2.5 py-1 text-[14px] hover:bg-stone disabled:opacity-30" aria-label="다음 달">›</button>
    </div>
  );
}

/** §9 넓은 화면: 가운데 본문 + 오른쪽 상세 패널. 좁은 화면에서는 패널이 본문 아래로 내려간다. */
export function SplitLayout({ children, aside, asideLabel, asideFirstOnMobile }: {
  children: React.ReactNode; aside: React.ReactNode; asideLabel: string; asideFirstOnMobile?: boolean;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className={cx("min-w-0 space-y-4", asideFirstOnMobile && "order-2 lg:order-1")}>{children}</div>
      <aside aria-label={asideLabel} className={cx("min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto", asideFirstOnMobile && "order-1 lg:order-2")}>
        {aside}
      </aside>
    </div>
  );
}

export type CheckState = "done" | "current" | "todo";
/** §9 진행은 체크리스트로: 끝난 단계 olive 체크, 지금 단계 saffron 점, 남은 단계 회색. */
export function Checklist({ items, label }: { items: { label: React.ReactNode; desc?: React.ReactNode; state: CheckState }[]; label: string }) {
  return (
    <ol aria-label={label} className="relative space-y-0">
      {items.map((it, i) => (
        <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
          {i < items.length - 1 && <span className={cx("absolute left-[11px] top-6 h-[calc(100%-20px)] w-px", it.state === "done" ? "bg-olive/40" : "bg-line")} aria-hidden />}
          <span
            className={cx(
              "relative z-[1] flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-200",
              it.state === "done" && "border-olive bg-olive text-white",
              it.state === "current" && "border-saffron bg-white",
              it.state === "todo" && "border-line bg-white",
            )}
            aria-hidden
          >
            {it.state === "done" && <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            {it.state === "current" && <span className="size-2.5 rounded-full bg-saffron" />}
          </span>
          <div className="min-w-0 pt-0.5">
            <p className={cx("text-[14px]", it.state === "todo" ? "text-muted" : "font-semibold text-ink")}>
              {it.label}
              <span className="sr-only">{it.state === "done" ? " (완료)" : it.state === "current" ? " (지금 할 일)" : " (남음)"}</span>
            </p>
            {it.desc && <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{it.desc}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** §9 결과는 카드로: 제목 · 한 줄 요약 · 행동 버튼. */
export function ResultCard({ title, summary, badge, actions, selected, onSelect, children }: {
  title: React.ReactNode; summary?: React.ReactNode; badge?: React.ReactNode; actions?: React.ReactNode;
  selected?: boolean; onSelect?: () => void; children?: React.ReactNode;
}) {
  return (
    <article className={cx("fade-in rounded-[18px] border bg-white p-4 transition-colors duration-200", selected ? "border-ink" : "border-line")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {onSelect
            ? <button type="button" onClick={onSelect} aria-pressed={selected} className="text-left text-[16px] font-bold hover:underline">{title}</button>
            : <h3 className="text-[16px] font-bold">{title}</h3>}
          {summary && <p className="mt-0.5 text-[13px] text-muted">{summary}</p>}
        </div>
        {badge}
      </div>
      {children && <div className="mt-3">{children}</div>}
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </article>
  );
}
