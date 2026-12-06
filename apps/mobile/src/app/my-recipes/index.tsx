import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import type { RecipeCard } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { IconButton, PrimaryButton, SecondaryButton } from "@/ui/Button";
import { ConfirmSheet } from "@/ui/Confirm";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 내 레시피(가져온·직접 쓴 개인 레시피). 나만 보이고 공개·판매되지 않는다. */
export default function MyRecipes() {
  const p = usePalette();
  const user = useUser();
  const list = useAsync(() => api.myRecipes.list(), [user?.id], !!user);
  useFocusEffect(useCallback(() => (user ? list.reload() : undefined), [user?.id])); // eslint-disable-line react-hooks/exhaustive-deps
  const [del, setDel] = useState<RecipeCard | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const remove = async () => {
    if (!del) return;
    try {
      await api.myRecipes.remove(del.id);
      setDel(null);
      list.reload();
    } catch (e) {
      setMsg(errorMessage(e));
    }
  };

  return (
    <Screen
      back
      title={t("내 레시피")}
      headline={{ soft: t("가져온 레시피를"), strong: t("나만 보게 모아요") }}
      subtitle={t("링크·글·사진에서 가져온 레시피는 나만 볼 수 있어요.")}
      footer={user ? <PrimaryButton label={t("레시피 가져오기")} onPress={() => router.push("/my-recipes/import")} /> : undefined}
    >
      {!user ? (
        <EmptyState icon="document-text-outline" title={t("로그인하면 쓸 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("내 레시피는 로그인하면 쓸 수 있어요."))} />} />
      ) : list.loading && !list.data ? (
        <Skeleton height={160} />
      ) : list.error && !list.data ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data?.length ? (
        list.data.map((r) => (
          <View key={r.id} style={[styles.row, glass(p)]}>
            <Pressable
              onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } })}
              accessibilityRole="button"
              accessibilityLabel={`${r.title}, ${t("나만 보기")}`}
              style={styles.main}
            >
              <Cover uri={r.coverUrl} category={r.category} style={styles.img} rounded={12} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold" numberOfLines={2}>
                  {r.title}
                </Text>
                <Text variant="caption" color={p.muted}>
                  <Ionicons name="lock-closed-outline" size={12} /> {t("나만 보기")} · {minutesLabel(r.minutes)} · {t("재료 {n}개", { n: r.totalIngredients })}
                </Text>
              </View>
            </Pressable>
            <IconButton icon="create-outline" label={t("{title} 고치기", { title: r.title })} onPress={() => router.push({ pathname: "/my-recipes/edit", params: { id: String(r.id) } })} />
            <IconButton icon="trash-outline" label={t("{title} 지우기", { title: r.title })} onPress={() => setDel(r)} />
          </View>
        ))
      ) : (
        <EmptyState
          icon="document-text-outline"
          title={t("아직 내 레시피가 없어요")}
          body={t("블로그 링크, 메모한 글, 요리책 사진에서 재료와 순서를 뽑아 드려요.")}
          action={<SecondaryButton label={t("직접 쓰기")} icon="create-outline" onPress={() => router.push("/my-recipes/edit")} />}
        />
      )}
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <ConfirmSheet
        visible={!!del}
        title={t("이 레시피를 지울까요?")}
        points={[t("\"{title}\"이(가) 내 레시피에서 사라져요.", { title: del?.title ?? "" }), t("지우면 되돌릴 수 없어요.")]}
        confirmLabel={t("지우기")}
        onConfirm={remove}
        onCancel={() => setDel(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: radius.card, padding: 10 },
  main: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin },
  img: { width: 56, height: 56 },
});
