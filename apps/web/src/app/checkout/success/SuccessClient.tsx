"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { PaymentIntent } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { clearCart } from "@/lib/storage";
import { appReturnHref } from "@/lib/checkout";
import { ResultCard } from "@/components/Cards";
import { SplitView } from "@/components/SplitView";
import { PrimaryButton, Screen, SecondaryButton } from "@/components/ui";
import { Skeleton } from "@/components/states";
import { OrderSummary, PaymentResultCard } from "../shared";

// StrictMode가 effect를 두 번 불러도, 같은 결제는 서버 승인을 한 번만 요청한다.
const inflight = new Map<string, Promise<PaymentIntent>>();

export function SuccessClient() {
  const sp = useSearchParams();
  const { refresh } = useAuth();
  const orderNo = sp.get("orderNo") ?? sp.get("orderId") ?? "";
  const token = sp.get("t") ?? undefined;
  const fromApp = sp.get("r") === "app";
  const paymentKey = sp.get("paymentKey");
  const amount = Number(sp.get("amount"));
  const authKey = sp.get("authKey");
  const customerKey = sp.get("customerKey");

  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!orderNo || (!paymentKey && !(authKey && customerKey))) { setErr(t("결제 정보가 없어요. 결제 내역에서 확인해 봐요.")); return; }
    if (paymentKey && !Number.isFinite(amount)) { setErr(t("결제 금액을 알 수 없어요.")); return; }
    const key = `${orderNo}:${paymentKey ?? authKey}`;
    let p = inflight.get(key);
    if (!p) {
      p = authKey && customerKey
        ? api.payments.confirmBilling({ orderNo, authKey, customerKey, t: token })
        : api.payments.confirm({ orderNo, paymentKey: paymentKey!, amount, t: token });
      inflight.set(key, p);
    }
    let alive = true;
    p.then((res) => {
      if (!alive) return;
      setIntent(res);
      if (res.status === "DONE") {
        if (res.kind === "ORDER") clearCart();
        if (res.kind === "SUBSCRIPTION") void refresh();
      }
    }, (e) => { if (alive) setErr(errorMessage(e)); });
    return () => { alive = false; };
  }, [orderNo, paymentKey, amount, authKey, customerKey, token, refresh]);

  const app = fromApp || !!intent?.appReturnUrl;
  return (
    <Screen>
      <h1 className="pt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{t("결제 결과")}</h1>
      <div className="mt-6">
        {intent ? (
          <SplitView paneLabel={t("결제 요약")} paneFirst pane={<OrderSummary intent={intent} phase={intent.status === "DONE" ? "done" : "failed"} />}>
            <PaymentResultCard intent={intent} app={app} />
          </SplitView>
        ) : err ? (
          <div className="max-w-xl">
            <ResultCard emoji="🥄" title={t("결제를 확인하지 못했어요")} summary={err}
              actions={app && orderNo
                ? <PrimaryButton href={appReturnHref({ orderNo, status: "FAILED" })}>{t("앱으로 돌아가기")}</PrimaryButton>
                : <>
                    <PrimaryButton href="/me/payments">{t("결제 내역 보기")}</PrimaryButton>
                    <SecondaryButton href="/">{t("홈으로")}</SecondaryButton>
                  </>}>
              <p className="text-[14px] text-muted">{t("돈이 나갔는데 이 화면이 보이면, 결제 내역을 먼저 확인해 주세요. 승인되지 않은 결제는 자동으로 취소돼요.")}</p>
            </ResultCard>
          </div>
        ) : (
          <div className="max-w-xl" aria-busy="true">
            <p className="mb-4 text-[17px] font-bold">{t("결제를 확인하고 있어요. 이 화면을 닫지 말아 주세요.")}</p>
            <Skeleton className="h-48" />
          </div>
        )}
      </div>
    </Screen>
  );
}
