"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import type { CheckoutKind, CheckoutRequest, PaymentIntent } from "@sotdam/shared";
import { localized, t } from "@sotdam/shared";
import { api } from "./api";
import { errorMessage } from "./errors";
import { readJson, writeJson } from "./storage";

/** 결제 종류 이름(사람이 읽는 말). */
export const kindLabel: Record<CheckoutKind, string> = localized({
  SUBSCRIPTION: "구독", RECIPE: "레시피", CLASS: "클래스", TIP: "응원", ORDER: "상품 주문", BOOKING: "체험 예약", PARTNER_PRO: "파트너 프로",
  JOB_POST: "채용 공고", HIRING_PLAN: "채용 이용권", TEAM_SEATS: "팀 이용권", API_PLAN: "데이터 API",
  LIVE: "라이브 강좌", SPONSORSHIP: "브랜드 협찬비",
});
export const statusLabel: Record<PaymentIntent["status"], string> = localized({
  READY: "결제 전", DONE: "결제 완료", FAILED: "결제 실패", CANCELED: "결제 취소", EXPIRED: "시간 지남",
});

// ───────── 결제를 시작한 화면 기억 ─────────
// PaymentIntent에는 '무엇을 샀는지'(레시피 slug 등)가 없어서, 결과 화면의 '보러 가기' 링크를 위해
// 결제를 시작한 화면 주소를 이 기기에 orderNo별로 기억해 둔다.
const RETURN_KEY = "checkoutReturn";
export function rememberReturn(orderNo: string, path: string) {
  const all = readJson<Record<string, { path: string; at: number }>>(RETURN_KEY, {});
  const cutoff = Date.now() - 7 * 24 * 3600_000;
  for (const k of Object.keys(all)) if (all[k].at < cutoff) delete all[k];
  all[orderNo] = { path, at: Date.now() };
  writeJson(RETURN_KEY, all);
}
export function readReturn(orderNo: string): string | null {
  return readJson<Record<string, { path: string; at: number }>>(RETURN_KEY, {})[orderNo]?.path ?? null;
}

/** 결과 화면에서 '산 것 보러 가기' 링크. */
export function boughtLink(intent: Pick<PaymentIntent, "orderNo" | "kind">): { href: string; label: string } {
  const back = readReturn(intent.orderNo);
  switch (intent.kind) {
    case "SUBSCRIPTION": return { href: "/me", label: t("내 구독 보기") };
    case "RECIPE": return { href: back ?? "/me/payments", label: t("레시피 보러 가기") };
    case "CLASS": return { href: back ?? "/classes", label: t("클래스 보러 가기") };
    case "TIP": return { href: back ?? "/", label: t("레시피로 돌아가기") };
    case "ORDER": return { href: "/me/payments#orders", label: t("주문 내역 보기") };
    case "BOOKING": return { href: "/me/payments#bookings", label: t("예약 내역 보기") };
    case "LIVE": return { href: back ?? "/me/lives", label: t("라이브 보러 가기") };
    case "JOB_POST": case "HIRING_PLAN": case "TEAM_SEATS": case "API_PLAN": return { href: "/me/payments", label: t("결제 내역 보기") };
    default: return { href: "/me/payments", label: t("결제 내역 보기") };
  }
}

/** checkoutUrl이 이 사이트의 /checkout/… 이면 내부 경로로 바꾼다(서버가 아는 웹 주소와 지금 주소가 달라도 동작). */
export function checkoutPath(intent: PaymentIntent): string {
  try {
    const u = new URL(intent.checkoutUrl, window.location.origin);
    if (u.pathname.startsWith("/checkout/")) return u.pathname + u.search;
    return u.toString();
  } catch {
    return `/checkout/${encodeURIComponent(intent.orderNo)}?t=${encodeURIComponent(intent.checkoutToken)}`;
  }
}

/** 앱으로 돌아가는 주소. status는 지금 결과로 맞춘다. */
export function appReturnHref(intent: Pick<PaymentIntent, "orderNo" | "status" | "appReturnUrl">): string {
  const raw = intent.appReturnUrl || `sotdam://checkout-result?orderNo=${encodeURIComponent(intent.orderNo)}`;
  try {
    const u = new URL(raw);
    u.searchParams.set("orderNo", intent.orderNo);
    u.searchParams.set("status", intent.status);
    return u.toString();
  } catch { return raw; }
}

/**
 * 모든 웹 결제의 시작점. payments.checkout → INSTANT(개발)면 바로 끝, 아니면 결제 페이지로 이동.
 * 로그인하지 않았으면 로그인 화면으로 보낸다.
 */
export function useCheckout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async (req: CheckoutRequest, opts?: { loggedIn: boolean; onDone?: (intent: PaymentIntent) => void }): Promise<PaymentIntent | null> => {
    const here = window.location.pathname + window.location.search + window.location.hash;
    if (opts && !opts.loggedIn) { router.push(`/login?next=${encodeURIComponent(here)}`); return null; }
    setBusy(true); setError(null);
    try {
      const intent = await api.payments.checkout({ ...req, returnTo: "web" });
      rememberReturn(intent.orderNo, here);
      if (intent.status === "DONE") { opts?.onDone?.(intent); return intent; }
      if (intent.status !== "READY") { setError(intent.failReason || t("결제를 시작하지 못했어요. 다시 해 봐요.")); return intent; }
      const path = checkoutPath(intent);
      if (path.startsWith("/")) router.push(path); else window.location.href = path;
      return intent;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally { setBusy(false); }
  }, [router]);

  return { start, busy, error, clearError: () => setError(null) };
}
