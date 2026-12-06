import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import type { RecipeCard } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useAsync } from "@/lib/useAsync";
import { TextButton } from "@/ui/Button";
import { ConfirmSheet } from "@/ui/Confirm";
import { RecipeCardView } from "@/ui/RecipeCardView";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";
import { IconCircle } from "@/ui/V5";

/** 박스 하나: 레시피 격자 + 빼기(5초 되돌리기) + 박스 지우기(확인 카드). */
export default function CollectionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const res = useAsync(() => api.collections.get(Number(id)), [id]);
  const [removed, setRemoved] = useState<RecipeCard | null>(null);
  const [hidden, setHidden] = useState<number[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const pendingRef = useRef<{ r: RecipeCard; t: ReturnType<typeof setTimeout> } | null>(null);
  const commit = (r: RecipeCard) => api.collections.removeRecipe(Number(id), r.id).catch((e) => setMsg(errorMessage(e)));
  // 화면을 떠나면 기다리던 빼기를 바로 보낸다
  useEffect(() => () => {
    if (pendingRef.current) {
      clearTimeout(pendingRef.current.t);
      commit(pendingRef.current.r);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const removeRecipe = (r: RecipeCard) => {
    if (pendingRef.current) {
      clearTimeout(pendingRef.current.t);
      commit(pendingRef.current.r);
    }
    setHidden((l) => [...l, r.id]);
    setRemoved(r);
    haptic.tap();
    const tm = setTimeout(() => {
      commit(r);
      pendingRef.current = null;
      setRemoved(null);
    }, 5000);
    pendingRef.current = { r, t: tm };
  };
  const undoRemove = () => {
    if (pendingRef.current) clearTimeout(pendingRef.current.t);
    pendingRef.current = null;
    if (removed) setHidden((l) => l.filter((x) => x !== removed.id));
    setRemoved(null);
  };

  const del = async () => {
    try {
      await api.collections.remove(Number(id));
      setConfirm(false);
      router.back();
    } catch (e) {
      setMsg(errorMessage(e));
    }
  };

  const c = res.data?.collection;
  const recipes = (res.data?.recipes ?? []).filter((r) => !hidden.includes(r.id));
  return (
    <Screen back title={t("레시피 박스")} headline={c ? { soft: t("내 레시피 박스"), strong: `${c.emoji ? c.emoji + " " : ""}${c.name}` } : undefined} right={c ? <IconCircle icon="trash-outline" label={t("박스 지우기")} onPress={() => setConfirm(true)} /> : undefined}>
      {res.loading && !res.data ? (
        <Skeleton height={200} />
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : recipes.length ? (
        <View style={styles.grid}>
          {recipes.map((r) => (
            <View key={r.id} style={styles.cell}>
              <RecipeCardView r={r} />
              <Pressable onPress={() => removeRecipe(r)} accessibilityRole="button" accessibilityLabel={t("{title} 박스에서 빼기", { title: r.title })} style={styles.remove}>
                <Ionicons name="remove-circle-outline" size={18} color={p.muted} />
                <Text variant="caption" color={p.muted}>
                  {t("빼기")}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <EmptyState icon="folder-open-outline" title={t("이 박스는 비어 있어요")} body={t("레시피 화면 위쪽 폴더 단추로 넣어 보세요.")} />
      )}
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      {removed ? (
        <View style={[styles.undo, { backgroundColor: p.surface2, borderColor: p.accent, borderWidth: 1 }]} accessibilityRole="alert">
          <Text variant="body" color={p.text} style={{ flex: 1 }} numberOfLines={1}>
            {t("{title}을(를) 뺐어요", { title: removed.title })}
          </Text>
          <TextButton
            label={t("되돌리기")}
            color={p.accent}
            onPress={undoRemove}
          />
        </View>
      ) : null}
      <ConfirmSheet
        visible={confirm}
        title={t("이 박스를 지울까요?")}
        points={[t("박스만 지워지고, 안에 있던 레시피와 저장 표시는 그대로예요."), t("지운 박스는 되돌릴 수 없어요.")]}
        confirmLabel={t("박스 지우기")}
        onConfirm={del}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cell: { width: "48%", gap: 2 },
  remove: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 48 },
  undo: { borderRadius: 14, paddingLeft: 16, paddingRight: 4, flexDirection: "row", alignItems: "center" },
});
