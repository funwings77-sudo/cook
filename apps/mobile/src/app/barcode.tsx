import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { router } from "expo-router";
import { won, type BarcodeLookup, t } from "@sotdam/shared";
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
import { glass, radius, usePalette } from "@/ui/theme";

/**
 * 바코드: 포장의 숫자를 적으면 솥담 마켓 상품에서 찾는다(외부 바코드 DB 없음).
 * 찾으면 상품 화면으로, 재료가 연결돼 있으면 '냉장고에 넣기'.
 * 카메라로 읽거나(EAN-13·EAN-8·UPC) 숫자를 직접 적는다. 카메라는 '카메라로 읽기'를 누를 때만 켠다.
 */
export default function Barcode() {
  const p = usePalette();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"find" | "pantry" | null>(null);
  const [found, setFound] = useState<BarcodeLookup | null>(null);
  const [searched, setSearched] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [perm, requestPerm] = useCameraPermissions();
  const clean = code.replace(/\D/g, "");

  const startScan = async () => {
    setMsg(null);
    if (!perm?.granted) {
      const r = await requestPerm();
      if (!r.granted) {
        setMsg(r.canAskAgain ? t("카메라를 허용하면 바코드를 읽을 수 있어요.") : t("설정에서 카메라를 허용해 주세요. 숫자로 적어도 찾을 수 있어요."));
        return;
      }
    }
    setScanning(true);
  };
  const onScanned = (r: BarcodeScanningResult) => {
    if (!scanning) return;
    const digits = r.data.replace(/\D/g, "");
    if (digits.length < 8) return;
    setScanning(false);
    haptic.success();
    setCode(digits);
    void find(digits);
  };

  const find = async (value: string = clean) => {
    setBusy("find");
    setMsg(null);
    setAdded(false);
    try {
      const r = await api.products.byBarcode(value);
      setFound(r);
      setSearched(value);
    } catch (e) {
      setFound(null);
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const toPantry = async () => {
    if (!requireLogin(t("냉장고에 넣으려면 로그인이 필요해요."))) return;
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
    <Screen back title={t("바코드")} headline={{ soft: t("바코드 하나로"), strong: t("상품을 찾아요") }} subtitle={t("카메라로 읽거나 바코드 아래 숫자를 적어 주세요.")}>
      {scanning ? (
        <View style={[styles.camera, glass(p)]}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
            onBarcodeScanned={scanning ? onScanned : undefined}
            accessibilityLabel={t("바코드 카메라 화면")}
          />
        </View>
      ) : null}
      {scanning ? (
        <SecondaryButton label={t("카메라 끄기")} icon="close" onPress={() => setScanning(false)} />
      ) : (
        <SecondaryButton label={t("카메라로 읽기")} icon="scan-outline" onPress={startScan} />
      )}
      {perm && !perm.granted && !perm.canAskAgain ? (
        <SecondaryButton label={t("설정 열기")} icon="settings-outline" onPress={() => Linking.openSettings().catch(() => undefined)} />
      ) : null}
      <Field
        label={t("바코드 숫자")}
        value={code}
        onChangeText={(v) => setCode(v.replace(/[^0-9]/g, ""))}
        keyboardType="number-pad"
        placeholder={t("예: 8801234567890")}
        maxLength={14}
        returnKeyType="search"
        onSubmitEditing={() => clean.length >= 8 && find()}
        hint={t("8~14자리 숫자예요. 솥담 마켓에 있는 상품만 찾을 수 있어요.")}
      />
      <PrimaryButton label={t("찾기")} onPress={() => find()} loading={busy === "find"} disabled={clean.length < 8} />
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
                  label={t("상품 보기")}
                  icon="bag-outline"
                  onPress={() => {
                    rememberProduct(found.product!);
                    router.push({ pathname: "/products/[id]", params: { id: String(found.product!.id) } });
                  }}
                />
                {found.ingredientSlug ? (
                  <SecondaryButton label={added ? t("냉장고에 넣었어요") : t("냉장고에 넣기")} icon={added ? "checkmark" : "snow-outline"} onPress={toPantry} disabled={added || busy === "pantry"} />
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
            title={t("마켓 상품은 없지만 재료는 알아요")}
            summary={t("가진 재료(냉장고)에 넣어 두면 그걸로 레시피를 찾아 드려요.")}
            actions={<SecondaryButton label={added ? t("냉장고에 넣었어요") : t("냉장고에 넣기")} icon={added ? "checkmark" : "snow-outline"} onPress={toPantry} disabled={added || busy === "pantry"} />}
          />
        ) : (
          <ResultCard icon="search-outline" title={t("찾지 못했어요")} summary={t("솥담 마켓에 없는 상품이에요. 숫자를 다시 확인해 주세요.")} />
        )
      ) : null}
      {added ? <PrimaryButton label={t("지금 만들 수 있는 요리 보기")} onPress={() => router.navigate("/fridge")} /> : null}
      {added ? <SecondaryButton label={t("내 주방에서 보기")} icon="basket-outline" onPress={() => router.push("/kitchen")} /> : null}
      <Text variant="caption" color={p.muted}>
        {t("카메라 화면은 기기 안에서만 쓰고 저장하거나 보내지 않아요.")}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  img: { width: 96, height: 96 },
  camera: { height: 240, borderRadius: radius.card, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth },
});
