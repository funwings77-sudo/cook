"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ANONYMOUS, loadTossPayments, type TossPaymentsWidgets } from "@tosspayments/tosspayments-sdk";
import type { PaymentIntent } from "@sotdam/shared";
import { orderNameLabel, t, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { errorKind, errorMessage } from "@/lib/errors";
import { useAsync } from "@/lib/hooks";
import { readReturn } from "@/lib/checkout";
import { ConfirmCard } from "@/components/Cards";
import { SplitView } from "@/components/SplitView";
import { PrimaryButton, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { AppReturn, OrderSummary, PaymentResultCard, PaymentTerms, uuid, withParams, type Phase } from "../shared";

export function CheckoutClient({ orderNo }: { orderNo: string }) {
  const sp = useSearchParams();
  const token = sp.get("t") ?? undefined;
  const fromApp = sp.get("r") === "app";
  const q = useAsync(() => api.payments.get(orderNo, token), [orderNo, token]);
  const [result, setResult] = useState<PaymentIntent | null>(null);
  const intent = result ?? q.data;
  const app = fromApp || !!intent?.appReturnUrl;

  if (q.loading && !intent) {
    return <Screen><Skeleton className="h-10 w-48 rounded-[10px]" /><div className="mt-6 grid gap-6"><Skeleton className="h-80" /><Skeleton className="h-64" /></div></Screen>;
  }
  if (!intent) {
    const kind = errorKind(q.error);
    return (
      <Screen className="max-w-2xl">
        <h1 className="pt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{t("결제하기")}</h1>
        <div className="mt-6">
          {kind === "notfound" || kind === "unauthorized"
            ? <EmptyState emoji="⏰" title={t("결제 페이지를 열 수 없어요")} body={t("결제할 수 있는 시간(30분)이 지났거나 주소가 바뀌었어요. 처음 화면에서 다시 시작해 주세요.")} />
            : <ErrorState error={q.error} onRetry={q.reload} />}
        </div>
      </Screen>
    );
  }

  const phase: Phase = intent.status === "DONE" ? "done" : intent.status === "READY" ? "pay" : "failed";
  return (
    <Screen>
      <h1 className="pt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{phase === "done" ? t("결제 결과") : t("결제하기")}</h1>
      <p className="mt-1 text-muted">{phase === "done" ? t("결제가 끝났어요.") : t("주문 내용을 확인하고 결제해요.")}</p>
      <div className="mt-6">
        <SplitView paneLabel={t("결제 요약")} paneFirst pane={<OrderSummary intent={intent} phase={phase} />}>
          {intent.status === "READY" ? (
            <PayPanel intent={intent} token={token} app={app} onResult={setResult} />
          ) : (
            <PaymentResultCard intent={intent} app={app} onRetryHref={readReturn(intent.orderNo) ?? undefined} />
          )}
        </SplitView>
      </div>
    </Screen>
  );
}

function PayPanel({ intent, token, app, onResult }: { intent: PaymentIntent; token?: string; app: boolean; onResult: (i: PaymentIntent) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const widgets = useRef<TossPaymentsWidgets | null>(null);
  const [widgetReady, setWidgetReady] = useState(false);
  const started = useRef(false);

  const isToss = intent.provider === "TOSS" && !!intent.clientKey;
  const billing = intent.mode === "BILLING";
  const useWidget = isToss && !billing;
  const extra = { orderNo: intent.orderNo, t: token, r: app ? "app" : undefined };
  const successUrl = withParams(intent.successUrl, extra);
  const failUrl = withParams(intent.failUrl, extra);

  // 토스 결제위젯: 금액 → 결제수단 → 약관 순서로 그린다. StrictMode에서 두 번 그리지 않게 막는다.
  useEffect(() => {
    if (!useWidget || started.current) return;
    started.current = true;
    (async () => {
      try {
        const toss = await loadTossPayments(intent.clientKey!);
        const w = toss.widgets({ customerKey: intent.customerKey || ANONYMOUS });
        await w.setAmount({ currency: "KRW", value: intent.amountKrw });
        await Promise.all([
          w.renderPaymentMethods({ selector: "#toss-payment-method" }),
          w.renderAgreement({ selector: "#toss-agreement" }),
        ]);
        widgets.current = w;
        setWidgetReady(true);
      } catch (e) {
        setErr(t("결제 화면을 열지 못했어요. 잠시 뒤 다시 해 봐요. ({error})", { error: (e as Error)?.message ?? t("알 수 없는 오류") }));
      }
    })();
  }, [useWidget, intent.clientKey, intent.customerKey, intent.amountKrw]);

  async function pay() {
    setBusy(true); setErr(null);
    try {
      if (intent.provider === "DEV" || !isToss) {
        // 개발 모드: 결제창 없이 서버 승인만 흉내 낸다(실제로 청구되지 않음).
        const res = billing
          ? await api.payments.confirmBilling({ orderNo: intent.orderNo, authKey: `dev_auth_${uuid()}`, customerKey: intent.customerKey, t: token })
          : await api.payments.confirm({ orderNo: intent.orderNo, paymentKey: `dev_${uuid()}`, amount: intent.amountKrw, t: token });
        setConfirm(false);
        onResult(res);
        return;
      }
      if (billing) {
        const toss = await loadTossPayments(intent.clientKey!);
        await toss.payment({ customerKey: intent.customerKey }).requestBillingAuth({ method: "CARD", successUrl, failUrl });
        return; // 성공·실패 주소로 이동한다
      }
      if (!widgets.current) { setErr(t("결제 화면이 아직 준비되지 않았어요.")); return; }
      await widgets.current.requestPayment({ orderId: intent.orderNo, orderName: intent.orderName, successUrl, failUrl });
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === "USER_CANCEL" || code === "PAY_PROCESS_CANCELED") setErr(t("결제를 그만뒀어요. 다시 하려면 아래 버튼을 눌러요."));
      else setErr(e instanceof Error && !("status" in e) ? e.message : errorMessage(e));
      setConfirm(false);
    } finally { setBusy(false); }
  }

  const dev = intent.provider === "DEV" || !isToss;
  const label = dev ? t("테스트 결제 (실제로 청구되지 않아요)") : billing ? t("카드 등록하고 {amount} 결제", { amount: won(intent.amountKrw) }) : t("{amount} 결제하기", { amount: won(intent.amountKrw) });

  return (
    <div className="space-y-6">
      {dev && (
        <div className="card p-[18px]">
          <p className="font-bold">{t("개발용 테스트 결제예요")}</p>
          <p className="mt-1 text-[15px] text-muted">{t("결제 키가 없는 개발 서버라서 진짜 돈이 나가지 않아요. 버튼을 누르면 결제가 끝난 것처럼 처리돼요.")}</p>
        </div>
      )}
      {useWidget && (
        <div>
          {!widgetReady && !err && <Skeleton className="h-64" />}
          <div id="toss-payment-method" />
          <div id="toss-agreement" />
        </div>
      )}
      {billing && !dev && (
        <p className="text-[15px] text-muted">{t("다음 화면에서 자동 결제에 쓸 카드를 등록해요. 등록이 끝나면 첫 결제가 되고 구독이 시작돼요.")}</p>
      )}
      <PaymentTerms intent={intent} />
      {err && <p role="alert" className="rounded-[18px] bg-stone px-4 py-[15px] font-semibold">{err}</p>}
      <PrimaryButton onClick={() => { setErr(null); setConfirm(true); }} disabled={busy || (useWidget && !widgetReady)} large>{label}</PrimaryButton>
      {app && <AppReturn intent={{ ...intent, status: "READY" }} auto={false} />}

      <ConfirmCard open={confirm} onCancel={() => setConfirm(false)} onConfirm={pay} busy={busy} error={err}
        title={billing ? t("카드를 등록하고 구독할까요?") : t("결제할까요?")}
        confirmLabel={dev ? t("테스트 결제하기") : billing ? t("카드 등록하기") : t("결제하기")}
        points={[
          <><b>{orderNameLabel(intent.orderName)}</b>, {won(intent.amountKrw)} {t("(부가세 포함)")}</>,
          billing ? t("첫 결제 뒤로는 구독 기간마다 같은 카드로 자동 결제돼요. ‘나’에서 언제든 해지할 수 있어요.") : t("결제가 끝나면 바로 쓸 수 있어요."),
          dev ? t("개발용이라 실제로 청구되지 않아요.") : t("다음 화면에서 토스페이먼츠 결제창이 열려요."),
        ]} />
    </div>
  );
}
