import { useEffect, useRef } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { won, type PaymentIntent } from "@sotdam/shared";
import { api } from "@/lib/api";
import { clearCart } from "@/lib/cart";
import { haptic } from "@/lib/haptics";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Checklist, type CheckItem } from "@/ui/Checklist";
import { FadeIn } from "@/ui/FadeIn";
import { ResultCard } from "@/ui/ResultCard";
import { Screen } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";

/** 결제 결과(sotdam://checkout-result?orderNo=&status= 로도 열린다). 주문 확인 → 결제 → 완료 체크리스트 + 결과 카드. */
export default function CheckoutResult() {
  const { orderNo } = useLocalSearchParams<{ orderNo: string; status?: string }>();
  const res = useAsync(() => api.payments.get(orderNo), [orderNo], !!orderNo);
  const intent = res.data;
  const polls = useRef(0);

  // 결제창에서 막 돌아온 직후엔 서버 승인이 조금 늦을 수 있어 몇 번 더 확인
  useEffect(() => {
    if (intent?.status !== "READY" || polls.current >= 4) return;
    const t = setTimeout(() => {
      polls.current++;
      res.reload();
    }, 2000);
    return () => clearTimeout(t);
  }, [intent, res]);

  useEffect(() => {
    if (intent?.status === "DONE") {
      haptic.success();
      if (intent.kind === "ORDER") clearCart();
    }
  }, [intent?.status, intent?.kind]);

  const what = intent?.kind === "BOOKING" ? "예약" : "주문";
  const steps = (i: PaymentIntent): CheckItem[] => {
    const done = i.status === "DONE";
    const failed = i.status === "FAILED" || i.status === "CANCELED" || i.status === "EXPIRED";
    return [
      { key: "confirm", title: `${what} 확인`, sub: i.orderName, state: "done" },
      { key: "pay", title: "결제", sub: failed ? (i.failReason ?? "결제가 끝나지 않았어요") : won(i.amountKrw), state: done ? "done" : "current" },
      { key: "done", title: "완료", sub: done ? `${what} 번호 ${i.resultId ?? i.orderNo}` : undefined, state: done ? "done" : "upcoming" },
    ];
  };

  return (
    <Screen
      back
      title="결제 결과"
      headline={
        !intent
          ? undefined
          : intent.status === "DONE"
            ? { soft: "결제가", strong: "끝났어요" }
            : intent.status === "READY"
              ? { soft: "결제를", strong: "확인하고 있어요" }
              : { soft: "결제가", strong: "끝나지 않았어요" }
      }
    >
      {!intent ? (
        res.loading ? (
          <>
            <Skeleton height={140} />
            <Skeleton height={120} />
          </>
        ) : (
          <ErrorState error={res.error} onRetry={res.reload} />
        )
      ) : (
        <FadeIn style={{ gap: 20 }}>
          <Checklist items={steps(intent)} />
          {intent.status === "DONE" ? (
            <ResultCard
              icon="checkmark-circle-outline"
              title={intent.kind === "BOOKING" ? "예약했어요" : "주문했어요"}
              summary={`${intent.orderName} · ${won(intent.amountKrw)}`}
              actions={
                <>
                  <SecondaryButton
                    label={intent.kind === "BOOKING" ? "예약 내역" : "주문 내역"}
                    onPress={() => router.replace({ pathname: "/orders", params: { tab: intent.kind === "BOOKING" ? "bookings" : "orders" } })}
                  />
                </>
              }
            />
          ) : intent.status === "READY" ? (
            <ResultCard
              icon="time-outline"
              title="결제를 확인하고 있어요"
              summary="결제창을 닫았다면 아직 결제가 안 된 거예요. 끝냈다면 잠시만 기다려 주세요."
              actions={<SecondaryButton label="다시 확인" icon="refresh" onPress={res.reload} />}
            />
          ) : (
            <ResultCard icon="close-circle-outline" title="결제가 되지 않았어요" summary={intent.failReason ?? "돈은 빠져나가지 않았어요. 다시 해 볼 수 있어요."} />
          )}
          <View>
            <PrimaryButton label="홈으로" onPress={() => router.dismissTo("/")} />
          </View>
        </FadeIn>
      )}
    </Screen>
  );
}
