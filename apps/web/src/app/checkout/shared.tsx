"use client";

import { useEffect, useState } from "react";
import type { PaymentIntent } from "@sotdam/shared";
import { orderNameLabel, t, won } from "@sotdam/shared";
import { appReturnHref, boughtLink, kindLabel } from "@/lib/checkout";
import { dateTimeText } from "@/lib/format";
import { Checklist, type CheckState } from "@/components/Checklist";
import { ResultCard } from "@/components/Cards";
import { PrimaryButton, SecondaryButton } from "@/components/ui";

export type Phase = "review" | "pay" | "done" | "failed";

/** 결제 진행: 주문 확인 → 결제 → 완료 */
export function CheckoutSteps({ phase }: { phase: Phase }) {
  const s = (i: number): CheckState => {
    const cur = phase === "review" ? 0 : phase === "pay" || phase === "failed" ? 1 : 3;
    return i < cur ? "done" : i === cur ? "current" : "todo";
  };
  return (
    <Checklist items={[
      { key: "review", label: t("주문 확인"), state: s(0) },
      { key: "pay", label: t("결제"), sub: phase === "failed" ? t("결제가 되지 않았어요") : undefined, state: s(1) },
      { key: "done", label: t("완료"), state: s(2) },
    ]} />
  );
}

/** 오른쪽 패널: 결제 요약 + 진행 단계 */
export function OrderSummary({ intent, phase }: { intent: Pick<PaymentIntent, "orderName" | "kind" | "amountKrw" | "orderNo" | "expiresAt">; phase: Phase }) {
  return (
    <div className="space-y-6">
      <section className="rounded-[18px] glass p-5">
        <h2 className="text-[15px] font-bold text-muted">{t("주문 내용")}</h2>
        <p className="mt-2 font-serif text-[19px] font-bold leading-snug">{orderNameLabel(intent.orderName)}</p>
        <p className="text-[14px] text-muted">{kindLabel[intent.kind]}</p>
        <div className="mt-4 flex items-end justify-between border-t border-line pt-4">
          <span className="text-[15px] font-semibold">{t("결제 금액")}</span>
          <span className="text-right">
            <span className="block text-[24px] font-extrabold tracking-tight">{won(intent.amountKrw)}</span>
            <span className="block text-[13px] text-muted">{t("부가세 포함")}</span>
          </span>
        </div>
        <p className="mt-3 text-[13px] text-muted">{t("주문 번호 {no}", { no: intent.orderNo })}{phase === "review" || phase === "pay" ? ` · ${t("{time}까지 결제할 수 있어요", { time: dateTimeText(intent.expiresAt) })}` : ""}</p>
      </section>
      <section className="px-1">
        <h2 className="mb-3 text-[15px] font-bold text-muted">{t("진행")}</h2>
        <CheckoutSteps phase={phase} />
      </section>
    </div>
  );
}

/** 결제 약관(종류별로 꼭 알아야 할 것만, 쉬운 말로) */
export function PaymentTerms({ intent }: { intent: Pick<PaymentIntent, "kind" | "mode"> }) {
  const lines: string[] = [];
  switch (intent.kind) {
    case "SUBSCRIPTION":
      lines.push(intent.mode === "BILLING" ? t("카드를 등록하면 첫 결제가 바로 되고, 그다음부터는 같은 날 자동으로 결제돼요.") : t("구독 기간마다 자동으로 결제돼요."));
      lines.push(t("언제든 ‘나’에서 해지할 수 있어요. 해지해도 남은 기간은 계속 쓸 수 있어요."));
      break;
    case "RECIPE": case "CLASS":
      lines.push(t("디지털 콘텐츠라서 열어 본 뒤에는 환불이 어려울 수 있어요."));
      lines.push(t("열어 보기 전이라면 결제한 날부터 7일 안에 취소를 요청할 수 있어요."));
      break;
    case "TIP":
      lines.push(t("응원은 크리에이터에게 전해져서 돌려받을 수 없어요."));
      break;
    case "ORDER":
      lines.push(t("상품은 각 판매자가 보내 줘요. 받은 날부터 7일 안에 반품을 요청할 수 있어요."));
      break;
    case "BOOKING":
      lines.push(t("예약을 바꾸거나 취소하려면 체험 호스트의 안내를 따라요."));
      break;
    default: break;
  }
  lines.push(t("가격은 부가세를 포함한 금액이에요."));
  lines.push(t("결제는 토스페이먼츠가 처리하고, 카드 번호는 솥담에 저장되지 않아요."));
  return (
    <section className="rounded-[18px] glass p-5">
      <h2 className="text-[15px] font-bold">{t("결제 전에 알아 두세요")}</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-muted">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </section>
  );
}

/** 앱에서 열었으면: '앱으로 돌아가기' 버튼 + 잠시 뒤 자동 이동 */
export function AppReturn({ intent, auto = true }: { intent: Pick<PaymentIntent, "orderNo" | "status" | "appReturnUrl">; auto?: boolean }) {
  const href = appReturnHref(intent);
  const [left, setLeft] = useState(3);
  useEffect(() => {
    if (!auto) return;
    const iv = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(iv);
  }, [auto]);
  useEffect(() => { if (auto && left <= 0) window.location.href = href; }, [auto, left, href]);
  return (
    <>
      {auto ? <PrimaryButton href={href}>{t("앱으로 돌아가기")}</PrimaryButton> : <SecondaryButton href={href} className="w-full">{t("결제하지 않고 앱으로 돌아가기")}</SecondaryButton>}
      {auto && left > 0 && <p className="text-center text-[13px] text-muted" aria-live="polite">{t("{n}초 뒤에 앱으로 돌아가요", { n: left })}</p>}
    </>
  );
}

/** 결제 결과 카드 */
export function PaymentResultCard({ intent, app, onRetryHref }: { intent: PaymentIntent; app: boolean; onRetryHref?: string }) {
  const done = intent.status === "DONE";
  const link = boughtLink(intent);
  const title = done ? t("결제했어요") : intent.status === "CANCELED" ? t("결제를 취소했어요") : intent.status === "EXPIRED" ? t("결제 시간이 지났어요") : intent.status === "READY" ? t("아직 결제하지 않았어요") : t("결제가 되지 않았어요");
  return (
    <ResultCard emoji={done ? "🎉" : "🥄"} title={title}
      summary={done ? `${orderNameLabel(intent.orderName)} · ${won(intent.amountKrw)} ${t("(부가세 포함)")}` : intent.failReason || `${orderNameLabel(intent.orderName)} · ${won(intent.amountKrw)}`}
      actions={app ? <AppReturn intent={intent} /> : done ? (
        <>
          <PrimaryButton href={link.href}>{t(link.label)}</PrimaryButton>
          <SecondaryButton href="/me/payments">{t("결제 내역 보기")}</SecondaryButton>
        </>
      ) : (
        <>
          {onRetryHref && <PrimaryButton href={onRetryHref}>{t("다시 결제하기")}</PrimaryButton>}
          <SecondaryButton href="/">{t("홈으로")}</SecondaryButton>
        </>
      )}>
      {done && intent.kind === "SUBSCRIPTION" && <p className="text-[15px]">{t("이제 구독 레시피를 처음부터 끝까지 볼 수 있어요.")}</p>}
      {done && (intent.kind === "ORDER" || intent.kind === "BOOKING") && <p className="text-[15px]">{t("확정 알림을 보내 드릴게요. 내역은 ‘나’에서 언제든 볼 수 있어요.")}</p>}
    </ResultCard>
  );
}

/** http(LAN)처럼 crypto.randomUUID가 없는 곳에서도 쓰는 UUID */
export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** 성공·실패 주소에 orderNo·t(·r)가 없으면 붙인다. 토스는 여기에 결과 값을 덧붙여 돌려보낸다. */
export function withParams(url: string, params: Record<string, string | undefined>): string {
  try {
    const u = new URL(url, window.location.origin);
    for (const [k, v] of Object.entries(params)) if (v && !u.searchParams.has(k)) u.searchParams.set(k, v);
    return u.toString();
  } catch { return url; }
}
