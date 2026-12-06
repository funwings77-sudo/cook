import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { t, won } from "@sotdam/shared";
import { errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { requireLogin } from "@/lib/session";
import { buyOneTime, isTier, PENDING_TEXT, UNAVAILABLE_TEXT, useStoreProducts, type OneTimeKind } from "@/lib/storePurchase";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { ConfirmCard } from "@/ui/Confirm";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

type Target = { kind: Extract<OneTimeKind, "RECIPE" | "CLASS">; id: number; title: string; priceKrw?: number; canBuyOne: boolean; includedInMaster?: boolean };

/**
 * 잠긴 레시피·클래스: 기능을 누르는 순간 한 번 뜨는 시트.
 * 구독(페이월) 또는 단품 인앱결제(가격이 스토어 가격 단계일 때만).
 */
export function UnlockSheet({ target, visible, onClose, onUnlocked }: { target: Target; visible: boolean; onClose: () => void; onUnlocked: () => void }) {
  const p = usePalette();
  const tiers = useStoreProducts();
  const [step, setStep] = useState<"choose" | "confirm">("choose");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const showBuyOne = target.canBuyOne && isTier(tiers.data, target.priceKrw);
  const isRecipe = target.kind === "RECIPE";

  useEffect(() => {
    if (visible) {
      setStep("choose");
      setMsg(null);
    }
  }, [visible]);

  const buy = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const out = await buyOneTime(target.kind, target.id, target.priceKrw!);
      if (out === "cancelled") return setStep("choose");
      if (out === "unavailable") return setMsg(t(UNAVAILABLE_TEXT));
      haptic.success();
      if (out === "pending") return setMsg(t(PENDING_TEXT));
      onUnlocked();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      {step === "confirm" ? (
        <ConfirmCard
          title={isRecipe ? t("이 레시피만 사요") : t("이 클래스만 사요")}
          amount={won(target.priceKrw ?? 0)}
          points={[
            t("\"{title}\"을(를) 계속 볼 수 있어요.", { title: target.title }),
            t("App Store·Google Play 계정으로 결제돼요."),
            t("결제가 끝나면 바로 열려요. 환불은 스토어 규정을 따라요."),
          ]}
          confirmLabel={t("결제하기")}
          onConfirm={buy}
          onCancel={() => setStep("choose")}
          busy={busy}
          note={msg}
        />
      ) : (
        <>
          <Text variant="h2">{target.kind === "RECIPE" ? t("나머지 단계를 열어 볼까요?") : t("이 강의를 열어 볼까요?")}</Text>
          <Text variant="body" color={p.muted}>
            {target.kind === "RECIPE"
              ? t("사진, 재료, 앞 2단계는 지금도 볼 수 있어요.")
              : target.includedInMaster
                ? t("마스터 구독에 포함된 클래스예요. 미리보기 강의는 지금도 볼 수 있어요.")
                : t("미리보기 강의는 지금도 볼 수 있어요.")}
          </Text>
          <View style={{ gap: 10 }}>
            {target.kind === "RECIPE" || target.includedInMaster ? (
              <PrimaryButton
                label={target.kind === "CLASS" ? t("마스터 구독으로 보기") : t("구독하고 모두 보기")}
                onPress={() => {
                  onClose();
                  router.push({ pathname: "/paywall", params: { reason: target.kind === "CLASS" ? "class" : "recipe" } });
                }}
              />
            ) : null}
            {showBuyOne ? (
              <SecondaryButton
                label={isRecipe ? t("이 레시피만 사기 · {price}", { price: won(target.priceKrw!) }) : t("이 클래스만 사기 · {price}", { price: won(target.priceKrw!) })}
                onPress={() => requireLogin(isRecipe ? t("레시피를 사려면 로그인이 필요해요.") : t("클래스를 사려면 로그인이 필요해요.")) && setStep("confirm")}
              />
            ) : target.canBuyOne && !target.includedInMaster && target.kind === "CLASS" ? (
              <Text variant="body" color={p.muted}>
                {t("이 클래스는 앱에서 아직 살 수 없어요.")}
              </Text>
            ) : null}
            {msg ? (
              <Text variant="body" color={p.muted} accessibilityRole="alert">
                {msg}
              </Text>
            ) : null}
          </View>
        </>
      )}
    </Sheet>
  );
}
