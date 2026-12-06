import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

const EMOJIS = ["📁", "🍚", "🥘", "🍞", "🫙", "🍰", "🥗", "🎉"];

/** 레시피 박스(폴더) 목록. FREE는 3개까지 — 4번째는 402 → 구독 안내. */
export default function Collections() {
  const p = usePalette();
  const user = useUser();
  const list = useAsync(() => api.collections.list(), [user?.id], !!user);
  useFocusEffect(useCallback(() => list.reload(), [])); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("📁");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.collections.create({ name: name.trim(), emoji });
      haptic.success();
      setOpen(false);
      setName("");
      list.reload();
    } catch (e) {
      if (errorKind(e) === "plan") {
        setOpen(false);
        router.push({ pathname: "/paywall", params: { reason: "box" } });
      } else setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen back title={t("레시피 박스")} headline={{ soft: t("저장한 레시피를"), strong: t("주제별로 묶어요") }} footer={user ? <PrimaryButton label={t("새 박스 만들기")} onPress={() => setOpen(true)} /> : undefined}>
      {!user ? (
        <EmptyState icon="folder-open-outline" title={t("로그인하면 박스를 만들 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => router.push({ pathname: "/login", params: { reason: t("레시피 박스는 로그인하면 쓸 수 있어요.") } })} />} />
      ) : list.loading && !list.data ? (
        <Skeleton height={140} />
      ) : list.error && !list.data ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.data?.length ? (
        <View style={styles.grid}>
          {list.data.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: "/collections/[id]", params: { id: String(c.id) } })}
              accessibilityRole="button"
              accessibilityLabel={t("{name}, 레시피 {n}개", { name: c.name, n: c.count })}
              style={({ pressed }) => [styles.box, glass(p), { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={styles.covers}>
                {c.coverUrls.length ? (
                  c.coverUrls.slice(0, 2).map((u) => <Cover key={u} uri={u} style={{ flex: 1, aspectRatio: 1 }} rounded={12} />)
                ) : (
                  <View style={[styles.emojiBox, { backgroundColor: p.surface }]}>
                    <Text style={{ fontSize: 36 }}>{c.emoji ?? "📁"}</Text>
                  </View>
                )}
              </View>
              <Text variant="bodyBold" numberOfLines={1}>
                {c.emoji ? `${c.emoji} ` : ""}
                {c.name}
              </Text>
              <Text variant="caption" color={p.muted}>
                {t("레시피 {n}개", { n: c.count })}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <EmptyState icon="folder-open-outline" title={t("아직 박스가 없어요")} body={t("레시피 화면 위쪽의 폴더 단추로도 넣을 수 있어요.")} />
      )}
      {user?.plan === "FREE" ? (
        <Text variant="caption" color={p.muted}>
          {t("무료로는 박스를 3개까지 만들 수 있어요.")}
        </Text>
      ) : null}

      <Sheet visible={open} onClose={() => setOpen(false)}>
        <Text variant="h2">{t("새 레시피 박스")}</Text>
        <View style={styles.emojis}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setEmoji(e)} accessibilityRole="radio" accessibilityState={{ checked: emoji === e }} accessibilityLabel={t("그림 {e}", { e })} style={[styles.emoji, { borderColor: emoji === e ? p.text : p.line }]}>
              <Text style={{ fontSize: 22 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
        <Field label={t("이름")} placeholder={t("예: 주말 집밥")} value={name} onChangeText={setName} maxLength={30} returnKeyType="done" onSubmitEditing={() => name.trim() && create()} />
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
        <PrimaryButton label={t("만들기")} onPress={create} disabled={!name.trim()} loading={busy} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  box: { width: "48%", borderWidth: 1, borderRadius: radius.card, padding: 10, gap: 4 },
  covers: { flexDirection: "row", gap: 6 },
  emojiBox: { flex: 1, aspectRatio: 2, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  emojis: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  emoji: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
