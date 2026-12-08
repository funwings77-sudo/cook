import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { won, t } from "@sotdam/shared";
import { errorMessage } from "@/lib/api";
import { attributionRecipeId, cartTotal, removeFromCart, restoreCartItem, setQty, useCart, MARKET_SELLER, type CartItem } from "@/lib/cart";
import { runCheckout } from "@/lib/checkout";
import { requireLogin, useUser } from "@/lib/session";
import { useCouponPicker } from "@/ui/V4";
import { IconButton, PrimaryButton, TextButton } from "@/ui/Button";
import { ConfirmSheet } from "@/ui/Confirm";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** 장바구니(실물 상품) → 웹 결제(토스). */
export default function Cart() {
  const p = usePalette();
  const items = useCart();
  const total = cartTotal(items);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [undo, setUndo] = useState<CartItem | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const user = useUser();
  const coupons = useCouponPicker(
    items.map((i) => ({ productId: i.productId, qty: i.qty })),
    !!user && items.length > 0,
  );
  const payable = Math.max(0, total - coupons.discount);

  const remove = (i: CartItem) => {
    removeFromCart(i.productId);
    setUndo(i);
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
  };

  const pay = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const intent = await runCheckout({
        kind: "ORDER",
        items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
        attributionRecipeId: attributionRecipeId(items),
        couponIds: coupons.couponIds.length ? coupons.couponIds : undefined,
      });
      coupons.reset();
      setConfirm(false);
      router.replace({ pathname: "/checkout-result", params: { orderNo: intent.orderNo } });
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      back
      title={t("장바구니")}
      headline={{ soft: t("담아 둔 물건을"), strong: t("확인해요") }}
      footer={items.length ? <PrimaryButton label={t("{amount} 주문하기", { amount: won(payable) })} onPress={() => requireLogin(t("주문하려면 로그인이 필요해요.")) && setConfirm(true)} /> : undefined}
    >
      {items.length ? (
        items.map((i) => (
          <View key={i.productId} style={[styles.row, glass(p)]}>
            <Cover uri={i.imageUrl} style={styles.img} rounded={14} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyBold" numberOfLines={2}>
                {i.title}
              </Text>
              <Text variant="caption" color={p.muted}>
                {i.seller === MARKET_SELLER ? t(i.seller) : i.seller} · {won(i.priceKrw)}
              </Text>
              <View style={styles.qty}>
                <IconButton icon="remove" label={t("하나 빼기")} onPress={() => (i.qty > 1 ? setQty(i.productId, i.qty - 1) : remove(i))} />
                <Text variant="bodyBold" accessibilityLabel={t("{n}개", { n: i.qty })}>
                  {i.qty}
                </Text>
                <IconButton icon="add" label={t("하나 더")} onPress={() => setQty(i.productId, i.qty + 1)} />
              </View>
            </View>
            <TextButton label={t("빼기")} onPress={() => remove(i)} />
          </View>
        ))
      ) : (
        <EmptyState icon="bag-outline" title={t("장바구니가 비었어요")} body={t("레시피의 '이 레시피에 쓰는 물건'에서 담을 수 있어요.")} />
      )}
      {coupons.node}
      {coupons.discount ? (
        <Text variant="bodyBold">
          {t("쿠폰 −{discount} · 결제할 금액 약 {amount}", { discount: won(coupons.discount), amount: won(payable) })}
        </Text>
      ) : null}
      {undo ? (
        <View style={[styles.undo, { backgroundColor: p.surface2, borderColor: p.accent, borderWidth: 1 }]} accessibilityRole="alert">
          <Text variant="body" color={p.text} style={{ flex: 1 }} numberOfLines={1}>
            {t("{title}을(를) 뺐어요", { title: undo.title })}
          </Text>
          <TextButton
            label={t("되돌리기")}
            color={p.accent}
            onPress={() => {
              restoreCartItem(undo);
              setUndo(null);
            }}
          />
        </View>
      ) : null}
      <Text variant="caption" color={p.muted}>
        {t("실물 상품은 안전한 웹 결제 창에서 결제해요. 결제가 끝나면 앱으로 돌아와요.")}
      </Text>
      <ConfirmSheet
        visible={confirm}
        title={t("이대로 주문할까요?")}
        amount={won(payable)}
        points={[
          t("{kinds}가지 상품, 모두 {n}개", { kinds: items.length, n: items.reduce((n, i) => n + i.qty, 0) }),
          ...(coupons.couponIds.length ? [t("쿠폰 {n}장 · −{discount} (최종 금액은 결제 창에서 확인해요)", { n: coupons.couponIds.length, discount: won(coupons.discount) })] : []),
t("결제 창이 열리고, 결제가 끝나면 판매자에게 주문이 전달돼요."), t("주문 취소·환불은 판매자 안내를 따라요.")]}
        confirmLabel={t("결제하러 가기")}
        onConfirm={pay}
        onCancel={() => setConfirm(false)}
        busy={busy}
        note={msg}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 12, alignItems: "center" },
  img: { width: 72, height: 72 },
  qty: { flexDirection: "row", alignItems: "center", gap: 10 },
  undo: { borderRadius: radius.small, paddingLeft: 16, paddingRight: 4, flexDirection: "row", alignItems: "center" },
});
