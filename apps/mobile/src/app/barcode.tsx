import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { won, type BarcodeLookup } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { pantryStore } from "@/lib/offline";
import { requireLogin } from "@/lib/session";
import { rememberProduct } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Field } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { radius, usePalette } from "@/ui/theme";

/**
 * 바코드: 포장의 숫자를 적으면 솥담 마켓 상품에서 찾는다(외부 바코드 DB 없음).
 * 찾으면 상품 화면으로, 재료가 연결돼 있으면 '냉장고에 넣기'.
 * 카메라로 읽기는 expo-camera가 필요해서 지금은 숫자 입력만 쓴다.
 */
export default function Barcode() {
  const p = usePalette();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"find" | "pantry" | null>(null);
  const [found, setFound] = useState<BarcodeLookup | null>(null);
  const [searched, setSearched] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const clean = code.replace(/\D/g, "");

  const find = async () => {
    setBusy("find");
    setMsg(null);
    setAdded(false);
    try {
      const r = await api.products.byBarcode(clean);
      setFound(r);
      setSearched(clean);
    } catch (e) {
      setFound(null);
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const toPantry = async () => {
    if (!requireLogin("냉장고에 넣으려면 로그인이 필요해요.")) return;
    setBusy("pantry");
    setMsg(null);
    try {
      const list = await api.pantry.addByBarcode(searched);
      pantryStore.set(list);
      haptic.success();
      setAdded(true);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen back title="바코드로 찾기" subtitle="포장 뒷면 바코드 아래 숫자를 적어 주세요.">
      <Field
        label="바코드 숫자"
        value={code}
        onChangeText={(t) => setCode(t.replace(/[^0-9]/g, ""))}
        keyboardType="number-pad"
        placeholder="예: 8801234567890"
        maxLength={14}
        returnKeyType="search"
        onSubmitEditing={() => clean.length >= 8 && find()}
        hint="8~14자리 숫자예요. 솥담 마켓에 있는 상품만 찾을 수 있어요."
      />
      <PrimaryButton label="찾기" onPress={find} loading={busy === "find"} disabled={clean.length < 8} />
      {msg ? (
        <Text variant="body" accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      {found ? (
        found.product ? (
          <ResultCard
            title={found.product.title}
            summary={`${found.product.seller.displayName} · ${won(found.product.priceKrw)}`}
            actions={
              <>
                <SecondaryButton
                  label="상품 보기"
                  icon="bag-outline"
                  onPress={() => {
                    rememberProduct(found.product!);
                    router.push({ pathname: "/products/[id]", params: { id: String(found.product!.id) } });
                  }}
                />
                {found.ingredientSlug ? (
                  <SecondaryButton label={added ? "냉장고에 넣었어요" : "냉장고에 넣기"} icon={added ? "checkmark" : "snow-outline"} onPress={toPantry} disabled={added || busy === "pantry"} />
                ) : null}
              </>
            }
          >
            <View style={styles.row}>
              <Cover uri={found.product.imageUrl} style={styles.img} rounded={radius.small} />
            </View>
          </ResultCard>
        ) : found.ingredientSlug ? (
          <ResultCard
            icon="leaf-outline"
            title="마켓 상품은 없지만 재료는 알아요"
            summary="가진 재료(냉장고)에 넣어 두면 그걸로 레시피를 찾아 드려요."
            actions={<SecondaryButton label={added ? "냉장고에 넣었어요" : "냉장고에 넣기"} icon={added ? "checkmark" : "snow-outline"} onPress={toPantry} disabled={added || busy === "pantry"} />}
          />
        ) : (
          <ResultCard icon="search-outline" title="찾지 못했어요" summary="솥담 마켓에 없는 상품이에요. 숫자를 다시 확인해 주세요." />
        )
      ) : null}
      {added ? <SecondaryButton label="내 주방에서 보기" icon="basket-outline" onPress={() => router.push("/kitchen")} /> : null}
      <Text variant="caption" color={p.muted}>
        카메라로 바코드를 읽는 기능은 준비 중이에요.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  img: { width: 96, height: 96 },
});
