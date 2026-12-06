"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { PaymentIntent } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { readReturn } from "@/lib/checkout";
import { ResultCard } from "@/components/Cards";
import { PrimaryButton, Screen, SecondaryButton } from "@/components/ui";
import { AppReturn, CheckoutSteps } from "../shared";

// StrictMode에서도 실패 기록은 한 번만 보낸다.
const reported = new Map<string, Promise<PaymentIntent | null>>();

function friendly(code: string | null): string {
  switch (code) {
    case "PAY_PROCESS_CANCELED": case "USER_CANCEL": return t("결제를 그만뒀어요.");
    case "REJECT_CARD_COMPANY": case "REJECT_CARD_PAYMENT": return t("카드사에서 결제를 받아 주지 않았어요. 다른 카드로 해 봐요.");
    case "EXCEED_MAX_DAILY_PAYMENT_COUNT": case "EXCEED_MAX_PAYMENT_AMOUNT": return t("카드 한도를 넘었어요. 다른 카드로 해 봐요.");
    case "INVALID_CARD_EXPIRATION": case "INVALID_STOPPED_CARD": return t("쓸 수 없는 카드예요. 다른 카드로 해 봐요.");
    case "PAY_PROCESS_ABORTED": return t("결제가 중간에 멈췄어요. 잠시 뒤 다시 해 봐요.");
    default: return t("결제가 되지 않았어요. 돈은 나가지 않았어요.");
  }
}

export function FailClient() {
  const sp = useSearchParams();
  const code = sp.get("code");
  const message = sp.get("message");
  const orderNo = sp.get("orderNo") ?? sp.get("orderId") ?? "";
  const token = sp.get("t") ?? undefined;
  const fromApp = sp.get("r") === "app";
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [retry, setRetry] = useState<string | null>(null);

  useEffect(() => {
    if (!orderNo) return;
    setRetry(readReturn(orderNo) ?? (token ? `/checkout/${encodeURIComponent(orderNo)}?t=${encodeURIComponent(token)}` : null));
    let p = reported.get(orderNo);
    if (!p) {
      p = api.payments.fail(orderNo, { code: code ?? undefined, message: message ?? undefined, t: token }).catch(() => null);
      reported.set(orderNo, p);
    }
    let alive = true;
    void p.then((res) => { if (alive && res) setIntent(res); });
    return () => { alive = false; };
  }, [orderNo, code, message, token]);

  const app = fromApp || !!intent?.appReturnUrl;
  return (
    <Screen className="max-w-xl">
      <h1 className="pt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{t("결제 결과")}</h1>
      <div className="mt-6">
        <ResultCard emoji="🥄" title={friendly(code)} summary={intent ? intent.orderName : undefined}
          actions={app && orderNo ? <AppReturn intent={{ orderNo, status: "FAILED", appReturnUrl: intent?.appReturnUrl }} /> : (
            <>
              {retry ? <PrimaryButton href={retry}>{t("다시 결제하기")}</PrimaryButton> : null}
              <SecondaryButton href="/">{t("홈으로")}</SecondaryButton>
            </>
          )}>
          {message && <p className="text-[14px] text-muted">{t("결제사 안내: {message}", { message })}{code ? ` (${code})` : ""}</p>}
        </ResultCard>
        <div className="mt-8 px-1"><CheckoutSteps phase="failed" /></div>
      </div>
    </Screen>
  );
}
