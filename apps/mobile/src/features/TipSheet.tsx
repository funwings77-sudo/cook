import { useEffect, useState } from "react";
import { View } from "react-native";
import { won, type RecipeDetail } from "@sotdam/shared";
import { errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { storeReady } from "@/lib/purchases";
import { requireLogin } from "@/lib/session";
import { buyOneTime, PENDING_TEXT, UNAVAILABLE_TEXT, useStoreProducts } from "@/lib/storePurchase";
import { Chip } from "@/ui/Chip";
import { PrimaryButton } from "@/ui/Button";
import { ConfirmCard } from "@/ui/Confirm";
import { Sheet } from "@/ui/Sheet";
import { Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

/** 크리에이터 응원: 스토어 응원 단계(sotdam_tip_{원}) 소모성 인앱결제. */
export function TipSheet({ recipe, visible, onClose }: { recipe: RecipeDetail; visible: boolean; onClose: () => void }) {
  const p = usePalette();
  const tiers = useStoreProducts();
  const amounts = (tiers.data?.tipTiers ?? []).slice(0, 3);
  const [amount, setAmount] = useState<number>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const chosen = amount ?? amounts[1] ?? amounts[0];

  useEffect(() => {
    if (visible) {
      setConfirm(false);
      setMsg(null);
    }
  }, [visible]);

  const send = async () => {
    if (!chosen) return;
    setBusy(true);
    setMsg(null);
    try {
      const out = await buyOneTime("TIP", recipe.id, chosen);
      if (out === "cancelled") return setConfirm(false);
      if (out === "unavailable") return setMsg(UNAVAILABLE_TEXT);
      haptic.success();
      setConfirm(false);
      setMsg(out === "pending" ? PENDING_TEXT : `${recipe.creator.displayName}님께 응원을 보냈어요. 고마워요!`);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      {confirm && chosen ? (
        <ConfirmCard
          title={`${recipe.creator.displayName}님께 응원 보내기`}
          amount={won(chosen)}
          points={["App Store·Google Play 계정으로 결제돼요.", "응원은 크리에이터에게 전해지고, 되돌릴 수 없어요."]}
          confirmLabel="보내기"
          onConfirm={send}
          onCancel={() => setConfirm(false)}
          busy={busy}
          note={msg}
        />
      ) : (
        <>
          <Text variant="h2">{recipe.creator.displayName}님 응원하기</Text>
          <Text variant="body" color={p.muted}>
            레시피가 좋았다면 작은 마음을 보내 주세요.
          </Text>
          {tiers.loading ? (
            <Skeleton height={48} />
          ) : amounts.length ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {amounts.map((a) => (
                <View key={a} style={{ flex: 1 }}>
                  <Chip label={won(a)} selected={chosen === a} onPress={() => setAmount(a)} />
                </View>
              ))}
            </View>
          ) : null}
          {storeReady() && amounts.length ? (
            <PrimaryButton label={`${won(chosen!)} 보내기`} onPress={() => requireLogin("응원하려면 로그인이 필요해요.") && setConfirm(true)} />
          ) : (
            <Text variant="bodyBold">스토어 결제 준비 중이에요</Text>
          )}
          {msg ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {msg}
            </Text>
          ) : null}
        </>
      )}
    </Sheet>
  );
}
