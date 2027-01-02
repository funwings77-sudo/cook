"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { askLogin } from "@/lib/askLogin";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiClientError, type Allergen, type Diet, type PublicUser, t } from "@sotdam/shared";
import { getLocale, won } from "@sotdam/shared";
import { errorKind, errorMessage } from "@/lib/errors";
import { allergenLabel, badgeLabel, dietLabel } from "@/lib/labels";
import { ChevronDown, Glyph, ShieldIcon, StarIcon } from "./Icons";
import { TopBar } from "./TopBar";
import { Headline } from "./ui";

/** "추정" 표시(DESIGN: 추정치는 항상 표시). */
export function EstimateTag({ className = "" }: { className?: string }) {
  return <span className={`text-[13px] font-medium text-muted ${className}`}>{t("추정")}</span>;
}

/** 1인분 재료비(추정) */
export function CostText({ krw, className = "" }: { krw?: number; className?: string }) {
  if (krw === undefined || krw === null) return null;
  return <span className={`inline-flex items-center gap-1 ${className}`}>{t("1인분 {price}", { price: won(krw) })} <EstimateTag /></span>;
}

export function DietBadges({ diets, allergens, max = 3, className = "" }: { diets?: Diet[]; allergens?: Allergen[]; max?: number; className?: string }) {
  const d = (diets ?? []).slice(0, max);
  const a = allergens ?? [];
  if (!d.length && !a.length) return null;
  return (
    <span className={`flex flex-wrap gap-x-2 text-[13px] leading-[19px] text-[var(--gold)] ${className}`}>
      {d.length > 0 && <span>{d.map((x) => dietLabel[x]).join(", ")}</span>}
      {a.length > 0 && (
        <span className="text-muted" title={a.map((x) => allergenLabel[x]).join(", ")}>
          {t("알레르기")} {a.length > 2 ? t("{list} 외 {n}", { list: a.slice(0, 2).map((x) => allergenLabel[x]).join(", "), n: a.length - 2 }) : a.map((x) => allergenLabel[x]).join(", ")}
        </span>
      )}
    </span>
  );
}

/** 안전 안내(tomato는 여기서만). */
export function SafetyNotice({ title, children, className = "" }: { title: string; children?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={`rounded-[18px] bg-sd-brand-weak px-4 py-3.5 ${className}`}>
      <p className="flex items-start gap-2.5 text-[16px] font-semibold"><ShieldIcon size={18} className="mt-1 text-[#8a5a00]" />{title}</p>
      {children && <div className="mt-1 text-[15px]">{children}</div>}
    </div>
  );
}

/** 구독이 필요할 때(402 PLAN_REQUIRED) 보여 주는 차분한 카드. */
export function UpgradeCard({ reason, className = "" }: { reason?: string; className?: string }) {
  return (
    <div className={`anim-fade rounded-[24px] bg-sd-brand-weak p-5 ${className}`}>
      <p className="font-serif text-[18px] font-bold">{t("구독하면 쓸 수 있어요")}</p>
      <p className="mt-1 text-[15px] text-muted">{reason ?? t("이 기능은 구독 회원에게 열려 있어요.")}</p>
      <Link href="/pricing" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-[15px] bg-sage px-5 text-[15px] font-bold text-on-sage">{t("요금제 보기")}</Link>
    </div>
  );
}

/**
 * 행동(버튼)의 오류를 보여 준다. 401 → 로그인 안내, 402/PLAN_REQUIRED → 업그레이드 카드,
 * 429 → 한도 안내, 409/422 → 서버가 준 쉬운 말.
 */
export function ActionError({ error, planReason, limitText, className = "" }: { error: unknown; planReason?: string; limitText?: string; className?: string }) {
  const pathname = usePathname();
  if (!error) return null;
  const k = errorKind(error);
  if (k === "plan") return <UpgradeCard reason={planReason} className={className} />;
  if (k === "unauthorized") {
    return (
      <p role="alert" className={`text-[15px] font-semibold ${className}`}>
        {t("로그인이 필요해요.")} <Link href={`/login?next=${encodeURIComponent(pathname ?? "/")}`} className="underline">{t("로그인하기")}</Link>
      </p>
    );
  }
  if (k === "limit") {
    return (
      <p role="alert" className={`text-[15px] font-semibold ${className}`}>
        {limitText ?? ((getLocale() === "ko" && error instanceof ApiClientError && error.body?.message) || t("쓸 수 있는 횟수를 다 썼어요."))} <Link href="/pricing" className="underline">{t("요금제 보기")}</Link>
      </p>
    );
  }
  return <p role="alert" className={`text-[15px] font-semibold ${className}`}>{errorMessage(error)}</p>;
}

/**
 * 버튼 하나의 비동기 행동. busy·error를 들고, 401이면 알리고 로그인 화면으로 보낸다(askLogin).
 * run이 돌려준 값을 그대로 돌려주고, 실패하면 undefined.
 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>, opts?: { redirectOn401?: boolean }): Promise<T | undefined> => {
    setBusy(true); setError(null);
    try { return await fn(); }
    catch (e) {
      if (errorKind(e) === "unauthorized" && opts?.redirectOn401 !== false) {
        askLogin();
      }
      setError(e);
      return undefined;
    } finally { setBusy(false); }
  }, []);
  return { busy, error, run, clear: () => setError(null), setError };
}

/** 짧은 알림(3초). */
export function useToast(ms = 3000) {
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const tm = setTimeout(() => setToast(null), ms); return () => clearTimeout(tm); }, [toast, ms]);
  const node = toast ? (
    <div className="in-col pointer-events-none fixed bottom-[96px] z-50 flex justify-center px-4"><div role="status" className="anim-fade pointer-events-auto w-fit rounded-[14px] bg-inverse px-5 py-3 text-[15px] font-semibold text-inverse-fg shadow-soft">{toast}</div></div>
  ) : null;
  return { show: setToast, node };
}

/** 사용자 이름 + 전문가/크리에이터 배지 */
export function UserName({ u, className = "" }: { u: PublicUser; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone text-[13px] font-bold">
        {u.avatarUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={u.avatarUrl} alt="" className="h-full w-full object-cover" />
          : u.displayName.slice(0, 1)}
      </span>
      <span className="font-bold">{u.displayName}</span>
      {u.badge && <span className={`rounded-[7px] px-2 text-[13px] font-bold leading-5 ${u.badge === "EXPERT" ? "bg-sd-brand-weak" : "bg-stone"}`}>{badgeLabel[u.badge]}</span>}
    </span>
  );
}

/** 별점 입력(48px 터치) */
export function StarInput({ value, onChange, label = t("별점") }: { value: number; onChange: (n: number) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={t("{n}점", { n })} onClick={() => onChange(value === n ? 0 : n)}
          className={`flex h-12 w-12 items-center justify-center ${n <= value ? "text-star" : "text-sd-stroke-contrast"}`}><StarIcon size={27} filled={n <= value} /></button>
      ))}
    </div>
  );
}

/** 사진·영상 고르기(숨긴 input + 48px 버튼) */
export function FilePick({ accept, label, icon, onPick, disabled, multiple }: { accept: string; label: string; icon?: string; onPick: (files: File[]) => void; disabled?: boolean; multiple?: boolean }) {
  return (
    <label className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[15px] border border-line bg-white px-5 text-[15px] font-bold ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      {icon && <Glyph e={icon} size={18} />}{label}
      <input type="file" accept={accept} multiple={multiple} className="sr-only" disabled={disabled}
        onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ""; if (fs.length) onPick(fs); }} />
    </label>
  );
}

/** 접히는 '자세히 보기' */
export function Details({ summary = t("자세히 보기"), children, className = "" }: { summary?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`group border-y border-line ${className}`}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 text-[16px] font-semibold">
        {summary}<ChevronDown size={18} className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="pb-5 text-[15px]">{children}</div>
    </details>
  );
}

/**
 * 탭이 아닌 화면의 머리말(DESIGN §10.4): 상단 막대(원형 뒤로 · 가운데 짧은 화면 이름 · 오른쪽 원형 버튼)
 * → 두 톤 큰 제목(soft 첫 줄, strong 둘째 줄) → 한 줄 설명 → action(알약 버튼 등, 제목 아래 줄).
 * back: 앱 안에서 지나온 화면이 없을 때 갈 곳(목록이나 상위 화면). bar={false}면 상단 막대 없이 제목만.
 */
export function PageHead({ title, soft, strong, sub, action, right, back = "/", bar = true }: {
  title: ReactNode; soft?: ReactNode; strong?: ReactNode; sub?: ReactNode; action?: ReactNode; right?: ReactNode; back?: string; bar?: boolean;
}) {
  return (
    <>
      {bar && <TopBar title={title} backHref={back} right={right} />}
      <Headline className="mt-2" soft={soft} strong={strong ?? title} />
      {sub && <p className="mt-1.5 text-[15px] leading-[23px] text-muted">{sub}</p>}
      {action && <div className="mt-4 flex flex-wrap items-center gap-2">{action}</div>}
    </>
  );
}
