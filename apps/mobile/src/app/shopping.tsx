import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { won, type Aisle, type ShoppingItem } from "@sotdam/shared";
import { addCartLines } from "@/lib/cart";
import { haptic } from "@/lib/haptics";
import { aisleLabel, AISLES } from "@/lib/labels";
import { useOnline } from "@/lib/network";
import {
  addShoppingItem,
  checkedToPantry,
  clearCheckedShopping,
  flushShopping,
  removeShoppingItem,
  restoreShoppingItems,
  toggleShoppingItem,
  useShoppingState,
} from "@/lib/shopping";
import { requireLogin, useUser } from "@/lib/session";
import { IconButton, PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { ConfirmSheet } from "@/ui/Confirm";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { EmptyState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 장보기 목록: 진열대별 묶음 · 체크 · 지우기(5초 되돌리기) · 산 것 → 냉장고 · 연결 상품 사기. 인터넷 없이도 된다. */
export default function Shopping() {
  const p = usePalette();
  const user = useUser();
  const online = useOnline();
  const { list, pending, syncedAt } = useShoppingState();
  const [text, setText] = useState("");
  const [undo, setUndo] = useState<{ items: ShoppingItem[]; label: string } | null>(null);
  const [confirmPantry, setConfirmPantry] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useFocusEffect(
    useCallback(() => {
      if (online) void flushShopping();
    }, [online]),
  );

  const showUndo = (items: ShoppingItem[], label: string) => {
    setUndo({ items, label });
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
  };

  const groups = useMemo(() => {
    const m = new Map<Aisle, ShoppingItem[]>();
    for (const i of list.items) m.set(i.aisle, [...(m.get(i.aisle) ?? []), i]);
    return AISLES.filter((a) => m.has(a)).map((a) => [a, m.get(a)!.slice().sort((x, y) => Number(x.checked) - Number(y.checked))] as const);
  }, [list.items]);

  const checkedCount = list.items.filter((i) => i.checked).length;
  const linked = list.items.filter((i) => i.product && !i.checked);
  const left = list.items.length - checkedCount;

  const add = () => {
    const t = text.trim();
    if (!t) return;
    // "두부 1모"처럼 쓰면 마지막 낱말을 분량으로
    const m = t.match(/^(.+?)\s+([0-9][^\s]*)$/);
    addShoppingItem(m ? m[1] : t, m ? m[2] : undefined);
    haptic.tap();
    setText("");
  };

  const buyLinked = () => {
    addCartLines(linked.map((i) => ({ productId: i.product!.id, title: i.product!.title, priceKrw: i.product!.priceKrw, qty: 1 })));
    haptic.success();
    router.push("/cart");
  };

  return (
    <Screen
      back
      title="장보기"
      headline={{ soft: "사야 할 재료를", strong: "하나씩 지워요" }}
      subtitle={list.items.length ? `${left}개 남았어요 · 예상 ${won(list.estTotalKrw)} (추정)` : undefined}
      footer={
        checkedCount ? (
          <View style={{ gap: 8 }}>
            <PrimaryButton label={`산 것 ${checkedCount}개 냉장고로 옮기기`} onPress={() => setConfirmPantry(true)} />
          </View>
        ) : undefined
      }
    >
      <View style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <Field placeholder="직접 넣기 (예: 두부 1모)" value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" accessibilityLabel="장볼 것 직접 넣기" />
        </View>
        <IconButton icon="add" label="넣기" onPress={add} bg={p.primaryBg} fg={p.primaryText} />
      </View>

      {pending.length && (!online || !user) ? (
        <View style={[styles.info, glass(p)]}>
          <Ionicons name={user ? "cloud-offline-outline" : "phone-portrait-outline"} size={18} color={p.muted} />
          <Text variant="caption" color={p.muted} style={{ flex: 1 }}>
            {user ? `기기에 저장했어요. 인터넷이 연결되면 바뀐 ${pending.length}개를 맞출게요.` : "기기에만 저장돼요. 로그인하면 다른 기기와 맞춰요."}
          </Text>
        </View>
      ) : syncedAt && user ? (
        <Text variant="caption" color={p.muted}>
          인터넷이 없어도 이 목록은 그대로 볼 수 있어요.
        </Text>
      ) : null}

      {groups.length ? (
        groups.map(([aisle, items]) => (
          <View key={aisle} style={[styles.group, glass(p)]}>
            <Text variant="bodyBold" accessibilityRole="header">
              {aisleLabel[aisle]}
            </Text>
            {items.map((i) => (
              <View key={i.id} style={styles.row}>
                <Pressable
                  onPress={() => {
                    haptic.tap();
                    toggleShoppingItem(i.id);
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: i.checked }}
                  accessibilityLabel={`${i.name}${i.amount ? ` ${i.amount}` : ""}`}
                  style={styles.check}
                >
                  <Ionicons name={i.checked ? "checkbox" : "square-outline"} size={26} color={i.checked ? p.olive : p.muted} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body" color={i.checked ? p.muted : p.text} style={{ textDecorationLine: i.checked ? "line-through" : "none" }}>
                      {i.name}
                      {i.amount ? <Text variant="caption" color={p.muted}>{`  ${i.amount}`}</Text> : null}
                    </Text>
                    {i.recipes.length || i.product ? (
                      <Text variant="caption" color={p.muted} numberOfLines={1}>
                        {[i.recipes.map((r) => r.title).join(", "), i.product ? `마켓: ${i.product.title} ${won(i.product.priceKrw)}` : ""].filter(Boolean).join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                  {i.estPriceKrw ? (
                    <Text variant="caption" color={p.muted}>
                      {won(i.estPriceKrw)}
                    </Text>
                  ) : null}
                </Pressable>
                <IconButton
                  icon="trash-outline"
                  label={`${i.name} 지우기`}
                  onPress={() => {
                    const it = removeShoppingItem(i.id);
                    if (it) showUndo([it], `${it.name}을(를) 지웠어요`);
                  }}
                />
              </View>
            ))}
          </View>
        ))
      ) : (
        <EmptyState icon="cart-outline" title="장볼 것이 없어요" body="레시피에서 '장보기 목록에 넣기'를 누르거나, 식단을 장보기로 보내 보세요." action={<SecondaryButton label="이번 주 식단 보기" icon="calendar-outline" onPress={() => router.push("/meal-plan")} />} />
      )}

      {list.items.length ? (
        <View style={{ gap: 8 }}>
          {linked.length ? (
            <SecondaryButton label={`연결된 상품 ${linked.length}개 장바구니에 담기`} icon="bag-add-outline" onPress={() => requireLogin("주문하려면 로그인이 필요해요.") && buyLinked()} />
          ) : null}
          {checkedCount ? (
            <TextButton
              label="산 것 지우기"
              onPress={() => {
                const done = clearCheckedShopping();
                if (done.length) showUndo(done, `${done.length}개를 지웠어요`);
              }}
            />
          ) : null}
          <Text variant="caption" color={p.muted}>
            예상 금액은 시장 평균가로 계산한 추정이에요.
          </Text>
        </View>
      ) : null}

      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}

      {undo ? (
        <View style={[styles.undo, { backgroundColor: p.surface2, borderColor: p.accent, borderWidth: 1 }]} accessibilityRole="alert">
          <Text variant="body" color={p.text} style={{ flex: 1 }}>
            {undo.label}
          </Text>
          <TextButton
            label="되돌리기"
            color={p.accent}
            onPress={() => {
              restoreShoppingItems(undo.items);
              setUndo(null);
            }}
          />
        </View>
      ) : null}

      <ConfirmSheet
        visible={confirmPantry}
        title="산 것을 냉장고로 옮길까요?"
        points={[`체크한 ${checkedCount}개가 '가진 재료'에 들어가요.`, "장보기 목록에서는 빠져요.", "가진 재료로 레시피를 찾을 때 바로 쓰여요."]}
        confirmLabel="옮기기"
        onConfirm={() => {
          const n = checkedToPantry();
          setConfirmPantry(false);
          haptic.success();
          setMsg(`${n}개를 냉장고에 넣었어요.`);
        }}
        onCancel={() => setConfirmPantry(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  addRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  info: { flexDirection: "row", gap: 8, alignItems: "center", borderWidth: 1, borderRadius: radius.small, padding: 12 },
  group: { borderRadius: radius.card, padding: 14, gap: 2, borderWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  check: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin, paddingVertical: 4 },
  undo: { borderRadius: radius.small, paddingLeft: 16, paddingRight: 4, flexDirection: "row", alignItems: "center" },
});
