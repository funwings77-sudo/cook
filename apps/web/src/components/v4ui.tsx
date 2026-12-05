"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { MyCoupon, Promotion, SponsorLabel } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind, errorMessage } from "@/lib/errors";
import { dateText } from "@/lib/format";

/** '광고' 표기(표시광고법). 판촉 쿠폰·협찬 레시피·광고 자리에서 빼지 않는다. */
export function AdLabel({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-center rounded-[20px] border border-line bg-paper px-2 text-[12px] font-bold leading-5 text-fg ${className}`}>광고</span>;
}

/** 협찬 레시피 표시: "광고 · {브랜드} 협찬" */
export function SponsorBadge({ sponsor, className = "", overlay }: { sponsor?: SponsorLabel | null; className?: string; overlay?: boolean }) {
  if (!sponsor) return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-[20px] px-2.5 py-0.5 text-[12px] font-bold ${overlay ? "bg-white/90 text-ink" : "border border-line text-fg"} ${className}`}>
      {sponsor.label ?? "광고"} · {sponsor.brand} 협찬
    </span>
  );
}

/** 체험단 표시(무상 제공 고지) */
export function TesterBadge({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-center rounded-[20px] bg-tile-butter px-2 text-[12px] font-bold leading-5 text-ink ${className}`}>체험단</span>;
}

/** 별점 표시(읽기 전용) */
export function Stars({ value, count, className = "" }: { value?: number; count?: number; className?: string }) {
  if (!value && !count) return null;
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] text-muted ${className}`}>
      <span aria-hidden className="text-saffron">★</span>
      <span className="font-semibold text-fg">{(value ?? 0).toFixed(1)}</span>
      {count !== undefined && <span>({count})</span>}
      <span className="sr-only">별점 {(value ?? 0).toFixed(1)}점, 리뷰 {count ?? 0}개</span>
    </span>
  );
}

/** 0~5 점수 슬라이더(48px 높이) */
export function ScoreSlider({ label, value, onChange, max = 5 }: { label: string; value: number; onChange: (n: number) => void; max?: number }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[15px] font-bold"><span>{label}</span><span aria-hidden className="text-muted">{value} / {max}</span></span>
      <input type="range" min={0} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`${value}점`} className="h-12 w-full accent-olive" />
    </label>
  );
}

/** 남은 시간 "2일 3시간 남음" / "12:30 남음". 1초마다 갱신. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), intervalMs); return () => clearInterval(t); }, [intervalMs]);
  return now;
}
export function remainText(ms: number): string {
  if (ms <= 0) return "곧 시작";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (d > 0) return `${d}일 ${h}시간 남음`;
  if (h > 0) return `${h}시간 ${m}분 남음`;
  return `${m}:${String(r).padStart(2, "0")} 남음`;
}
export function Countdown({ to, className = "" }: { to: string; className?: string }) {
  const now = useNow(1000);
  const ms = new Date(to).getTime() - now;
  return <span className={className} aria-live="off">{remainText(ms)}</span>;
}

/** 작은 행 단위 상태 줄(목록 상단 상태 문구용) */
export function StatusPill({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "ok" | "dark" }) {
  const cls = tone === "ok" ? "bg-olive text-white" : tone === "dark" ? "bg-inverse text-inverse-fg" : "bg-stone text-fg";
  return <span className={`inline-flex items-center rounded-[20px] px-2.5 py-0.5 text-[12px] font-bold ${cls}`}>{children}</span>;
}

/**
 * 판촉 쿠폰 칩: 레시피 재료(recipeId)나 상품(productId)에 걸린 쿠폰을 보여 주고 '받기'.
 * 항상 '광고' 표기. 쿠폰이 없거나 못 불러오면 조용히 숨긴다(본문을 가리지 않게).
 */
export function CouponChips({ recipeId, productId, className = "", title = "받을 수 있는 쿠폰" }: { recipeId?: number; productId?: number; className?: string; title?: string }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.promotions.list({ recipeId, productId }), [recipeId, productId, user?.id], ready);
  const [claimed, setClaimed] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const list = (q.data ?? []).filter((p) => p.status === "ACTIVE" && (!p.product.adultOnly || user?.adultVerified));
  if (q.loading || q.error || !list.length) return null;

  async function claim(p: Promotion) {
    if (!user) { window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`; return; }
    setBusy(p.id); setMsg(null);
    try {
      await api.promotions.claim(p.id);
      setClaimed((c) => ({ ...c, [p.id]: true }));
      setMsg("쿠폰을 받았어요. 주문할 때 고를 수 있어요.");
    } catch (e) {
      const code = (e as { body?: { code?: string } })?.body?.code;
      setMsg(code === "SOLD_OUT" ? "쿠폰이 다 나갔어요." : errorKind(e) === "unauthorized" ? "로그인이 필요해요." : errorMessage(e));
    } finally { setBusy(null); }
  }

  return (
    <section aria-label={title} className={`rounded-[22px] border border-line p-4 ${className}`}>
      <p className="flex items-center gap-2 text-[15px] font-bold">{title} <AdLabel /></p>
      <ul className="mt-2 space-y-2">
        {list.map((p) => {
          const got = p.claimedByMe || claimed[p.id];
          return (
            <li key={p.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug">{p.title}</span>
                <span className="block text-[13px] text-muted">
                  {p.brand.displayName} · {won(p.discountKrw)} 할인{p.minQty > 1 ? ` · ${p.minQty}개 이상` : ""} · {dateText(p.endsAt)}까지{p.remaining <= 20 ? ` · ${p.remaining}장 남음` : ""}
                </span>
              </span>
              <button type="button" onClick={() => claim(p)} disabled={got || busy === p.id || p.remaining <= 0}
                className={`min-h-12 shrink-0 rounded-[20px] px-4 text-[14px] font-bold disabled:opacity-60 ${got ? "bg-stone text-muted" : "bg-inverse text-inverse-fg"}`}>
                {got ? "받았어요" : p.remaining <= 0 ? "다 나갔어요" : busy === p.id ? "받는 중…" : "받기"}
              </button>
            </li>
          );
        })}
      </ul>
      {msg && <p role="status" className="mt-2 text-[14px] font-semibold">{msg} {msg.startsWith("쿠폰을 받") && <Link href="/me/coupons" className="underline">내 쿠폰</Link>}</p>}
    </section>
  );
}

/** 쿠폰이 이 장바구니에 쓸 수 있는지(상품·최소 수량·기한·미사용) */
export function couponApplies(c: MyCoupon, lines: { productId: number; qty: number }[], now = Date.now()): boolean {
  if (c.usedAt) return false;
  if (new Date(c.expiresAt).getTime() < now) return false;
  const line = lines.find((l) => l.productId === c.promotion.product.id);
  return !!line && line.qty >= Math.max(1, c.promotion.minQty);
}

/**
 * 주문할 때 쓸 쿠폰 고르기. 장바구니 상품에 맞는 내 쿠폰만 보여 주고, 상품 하나에 쿠폰 하나.
 * 고른 쿠폰 id와 할인 합계(화면 표시용 — 최종 금액은 서버가 계산)를 돌려준다.
 */
export function useCouponPicker(lines: { productId: number; qty: number }[], enabled: boolean) {
  const q = useAsync(() => api.promotions.myCoupons("USABLE"), [enabled], enabled);
  const [picked, setPicked] = useState<number[]>([]);
  const usable = (q.data ?? []).filter((c) => couponApplies(c, lines));
  const valid = picked.filter((id) => usable.some((c) => c.id === id));
  const discount = usable.filter((c) => valid.includes(c.id)).reduce((n, c) => n + c.promotion.discountKrw, 0);
  function toggle(c: MyCoupon) {
    setPicked((cur) => {
      if (cur.includes(c.id)) return cur.filter((x) => x !== c.id);
      const sameProduct = usable.filter((u) => u.promotion.product.id === c.promotion.product.id).map((u) => u.id);
      return [...cur.filter((x) => !sameProduct.includes(x)), c.id];
    });
  }
  const node = !enabled || q.loading || q.error || !usable.length ? null : (
    <fieldset className="mt-3 rounded-[14px] border border-line p-3">
      <legend className="flex items-center gap-2 px-1 text-[14px] font-bold">쓸 수 있는 쿠폰 <AdLabel /></legend>
      <ul className="space-y-1">
        {usable.map((c) => (
          <li key={c.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={valid.includes(c.id)} onChange={() => toggle(c)} className="h-5 w-5 accent-olive" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{c.promotion.title}</span>
                <span className="block text-[12px] text-muted">{c.promotion.product.title} · {dateText(c.expiresAt)}까지</span>
              </span>
              <span className="text-[14px] font-bold">−{won(c.promotion.discountKrw)}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
  return { couponIds: valid, discount, node, reset: () => setPicked([]) };
}
