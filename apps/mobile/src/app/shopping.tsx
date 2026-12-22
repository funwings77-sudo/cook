import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { pantryHas, t, won, type Aisle, type ShoppingItem } from "@sotdam/shared";
import { addCartLines } from "@/lib/cart";
import { haptic } from "@/lib/haptics";
import { aisleLabel, AISLES } from "@/lib/labels";
import { useOnline } from "@/lib/network";
import { pantryStore } from "@/lib/offline";
import { useStore } from "@/lib/store";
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
  // 내 냉장고에 이미 있는 재료(체크 안 한 것): 표시하고 한 번에 뺄 수 있게
  const pantry = useStore(pantryStore, (s) => s);
  const inFridge = list.items.filter((i) => !i.checked && pantryHas(i.name, pantry));
  const removeInFridge = () => {
    const gone = inFridge.map((i) => removeShoppingItem(i.id)).filter((x): x is ShoppingItem => !!x);
    if (gone.length) { haptic.success(); showUndo(gone, t("냉장고에 있는 {n}개를 뺐어요", { n: gone.length })); }
  };
  const linked = list.items.filter((i) => i.product && !i.checked);
  const left = list.items.length - checkedCount;

  const add = () => {
    const v = text.trim();
    if (!v) return;
    // "두부 1모"처럼 쓰면 마지막 낱말을 분량으로
    const m = v.match(/^(.+?)\s+([0-9][^\s]*)$/);
    addShoppingItem(m ? m[1] : v, m ? m[2] : undefined);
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
      title={t("장보기")}
      headline={{ soft: t("사야 할 재료를"), strong: t("하나씩 지워요") }}
      subtitle={list.items.length ? t("{left}개 남았어요 · 예상 {total} (추정)", { left, total: won(list.estTotalKrw) }) : undefined}
      footer={
        checkedCount ? (
          <View style={{ gap: 8 }}>
            <PrimaryButton label={t("산 것 {n}개 냉장고로 옮기기", { n: checkedCount })} onPress={() => setConfirmPantry(true)} />
          </View>
        ) : undefined
      }
    >
      <View style={styles.addRow}>
        <View style={{ flex: 1 }}>
          <Field placeholder={t("직접 넣기 (예: 두부 1모)")} value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" accessibilityLabel={t("장볼 것 직접 넣기")} />
        </View>
        <IconButton icon="add" label={t("넣기")} onPress={add} bg={p.primaryBg} fg={p.primaryText} />
      </View>

      {pending.length && (!online || !user) ? (
        <View style={[styles.info, glass(p)]}>
          <Ionicons name={user ? "cloud-offline-outline" : "phone-portrait-outline"} size={18} color={p.muted} />
          <Text variant="caption" color={p.muted} style={{ flex: 1 }}>
            {user ? t("기기에 저장했어요. 인터넷이 연결되면 바뀐 {n}개를 맞출게요.", { n: pending.length }) : t("기기에만 저장돼요. 로그인하면 다른 기기와 맞춰요.")}
          </Text>
        </View>
      ) : syncedAt && user ? (
        <Text variant="caption" color={p.muted}>
          {t("인터넷이 없어도 이 목록은 그대로 볼 수 있어요.")}
        </Text>
      ) : null}

      {inFridge.length ? (
        <View style={[styles.info, { backgroundColor: p.accentSoft, borderColor: "transparent", borderRadius: radius.card }]}>
          <Text variant="caption" color={p.text} style={{ flex: 1 }}>
            {t("🧊 {n}개는 냉장고에 이미 있어요: {items}", { n: inFridge.length, items: inFridge.slice(0, 3).map((i) => i.name).join(", ") + (inFridge.length > 3 ? " " + t("등") : "") })}
          </Text>
          <TextButton label={t("목록에서 빼기")} color={p.gold} onPress={removeInFridge} />
        </View>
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
                    {!i.checked && pantryHas(i.name, pantry) ? (
                      <Text variant="caption" color={p.gold}>{t("냉장고에 있어요")}</Text>
                    ) : null}
                    {i.recipes.length || i.product ? (
                      <Text variant="caption" color={p.muted} numberOfLines={1}>
                        {[i.recipes.map((r) => r.title).join(", "), i.product ? t("마켓: {title} {price}", { title: i.product.title, price: won(i.product.priceKrw) }) : ""].filter(Boolean).join(" · ")}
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
                  label={t("{name} 지우기", { name: i.name })}
                  onPress={() => {
                    const it = removeShoppingItem(i.id);
                    if (it) showUndo([it], t("{name}을(를) 지웠어요", { name: it.name }));
                  }}
                />
              </View>
            ))}
          </View>
        ))
      ) : (
        <EmptyState icon="cart-outline" title={t("장볼 것이 없어요")} body={t("레시피에서 '장보기 목록에 넣기'를 누르거나, 식단을 장보기로 보내 보세요.")} action={<SecondaryButton label={t("이번 주 식단 보기")} icon="calendar-outline" onPress={() => router.push("/meal-plan")} />} />
      )}

      {list.items.length ? (
        <View style={{ gap: 8 }}>
          {linked.length ? (
            <SecondaryButton label={t("연결된 상품 {n}개 장바구니에 담기", { n: linked.length })} icon="bag-add-outline" onPress={() => requireLogin(t("주문하려면 로그인이 필요해요.")) && buyLinked()} />
          ) : null}
          {checkedCount ? (
            <TextButton
              label={t("산 것 지우기")}
              onPress={() => {
                const done = clearCheckedShopping();
                if (done.length) showUndo(done, t("{n}개를 지웠어요", { n: done.length }));
              }}
            />
          ) : null}
          <Text variant="caption" color={p.muted}>
            {t("예상 금액은 시장 평균가로 계산한 추정이에요.")}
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
            label={t("되돌리기")}
            color={p.gold}
            onPress={() => {
              restoreShoppingItems(undo.items);
              setUndo(null);
            }}
          />
        </View>
      ) : null}

      <ConfirmSheet
        visible={confirmPantry}
        title={t("산 것을 냉장고로 옮길까요?")}
        points={[t("체크한 {n}개가 '가진 재료'에 들어가요.", { n: checkedCount }), t("장보기 목록에서는 빠져요."), t("가진 재료로 레시피를 찾을 때 바로 쓰여요.")]}
        confirmLabel={t("옮기기")}
        onConfirm={() => {
          const n = checkedToPantry();
          setConfirmPantry(false);
          haptic.success();
          setMsg(t("{n}개를 냉장고에 넣었어요.", { n }));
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
