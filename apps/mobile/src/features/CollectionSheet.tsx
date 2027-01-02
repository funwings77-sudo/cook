import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ic, Ionicons } from "@/ui/Icon";
import { t, type RecipeCollection } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Sheet } from "@/ui/Sheet";
import { Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 레시피 박스에 넣기/빼기. FREE 4번째 박스는 402 → 구독 안내. */
export function CollectionSheet({ recipeId, visible, onClose }: { recipeId: number; visible: boolean; onClose: () => void }) {
  const p = usePalette();
  const [list, setList] = useState<RecipeCollection[] | null>(null);
  const [inIds, setInIds] = useState<number[]>([]);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<number | "new" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setMsg(null);
    setList(null);
    Promise.all([api.collections.list(), api.collections.containing(recipeId).catch(() => [] as number[])])
      .then(([l, ids]) => {
        setList(l);
        setInIds(ids);
      })
      .catch((e) => {
        setList([]);
        setMsg(errorMessage(e));
      });
  }, [visible, recipeId]);

  const toggle = async (c: RecipeCollection) => {
    const on = inIds.includes(c.id);
    setBusy(c.id);
    setMsg(null);
    try {
      const upd = on ? await api.collections.removeRecipe(c.id, recipeId) : await api.collections.add(c.id, recipeId);
      haptic.tap();
      setInIds((l) => (on ? l.filter((x) => x !== c.id) : [...l, c.id]));
      setList((l) => l?.map((x) => (x.id === c.id ? upd : x)) ?? l);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy("new");
    setMsg(null);
    try {
      const c = await api.collections.create({ name });
      const upd = await api.collections.add(c.id, recipeId);
      haptic.success();
      setList((l) => [...(l ?? []), upd]);
      setInIds((l) => [...l, c.id]);
      setNewName("");
      setCreating(false);
    } catch (e) {
      if (errorKind(e) === "plan") {
        onClose();
        router.push({ pathname: "/paywall", params: { reason: "box" } });
        return;
      }
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t("레시피 박스에 넣기")}</Text>
      <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
        {list === null ? (
          <View style={{ gap: 8 }}>
            <Skeleton height={56} />
            <Skeleton height={56} />
          </View>
        ) : list.length === 0 ? (
          <Text variant="body" color={p.muted}>
            {t("아직 박스가 없어요. 아래에서 하나 만들어 볼까요?")}
          </Text>
        ) : (
          list.map((c) => {
            const on = inIds.includes(c.id);
            return (
              <Pressable
                key={c.id}
                onPress={() => toggle(c)}
                disabled={busy !== null}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, busy: busy === c.id }}
                accessibilityLabel={`${c.name}, ${t("레시피 {n}개", { n: c.count })}`}
                style={[styles.row, glass(p)]}
              >
                {c.emoji ? <Text style={{ fontSize: 22 }}>{c.emoji}</Text> : <Ic name="box" size={22} />}
                <View style={{ flex: 1 }}>
                  <Text variant="bodyBold">{c.name}</Text>
                  <Text variant="caption" color={p.muted}>
                    {t("레시피 {n}개", { n: c.count })}
                  </Text>
                </View>
                <Ionicons name={on ? "checkbox" : "square-outline"} size={26} color={on ? p.olive : p.muted} />
              </Pressable>
            );
          })
        )}
      </ScrollView>
      {creating ? (
        <View style={{ gap: 10 }}>
          <Field label={t("새 박스 이름")} placeholder={t("예: 주말 집밥")} value={newName} onChangeText={setNewName} maxLength={30} autoFocus returnKeyType="done" onSubmitEditing={create} />
          <PrimaryButton label={t("만들고 넣기")} onPress={create} disabled={!newName.trim()} loading={busy === "new"} />
        </View>
      ) : (
        <SecondaryButton label={t("새 박스 만들기")} icon="add" onPress={() => setCreating(true)} />
      )}
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.buttonH, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6, borderRadius: radius.small },
});
