import { useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { levelLabel, t, won, type ClassCourse } from "@sotdam/shared";
import { api } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { useAsync } from "@/lib/useAsync";
import { Cover } from "@/ui/Cover";
import { useScrollTop } from "@/ui/ScrollTop";
import { ScreenHeader } from "@/ui/Screen";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, skyBg, space, usePalette } from "@/ui/theme";

export default function Classes() {
  const p = usePalette();
  const top = useScrollTop();
  const insets = useSafeAreaInsets();
  const list = useAsync(() => api.classes.list(), []);

  const renderItem = useCallback(
    ({ item }: { item: ClassCourse }) => (
      <Pressable
        onPress={() => router.push({ pathname: "/classes/[id]", params: { id: String(item.id) } })}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, glass(p), { opacity: pressed ? 0.8 : 1 }]}
      >
        <Cover uri={item.coverUrl} style={styles.cover} rounded={16} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyBold" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="caption" color={p.muted}>
            {item.creator.displayName} · {t("{n}강", { n: item.lessons })} · {minutesLabel(item.minutes)} · {levelLabel[item.level]}
          </Text>
          <Text variant="caption">{item.includedInMaster ? t("마스터 구독에 포함") : won(item.priceKrw)}</Text>
        </View>
      </Pressable>
    ),
    [p],
  );

  return (
    <View style={[{ flex: 1, paddingTop: insets.top }, skyBg(p)]}>
      <OfflineBanner />
      <FlashList
        ref={top.ref}
        {...top.scrollProps}
        data={list.data ?? []}
        renderItem={renderItem}
        keyExtractor={(c) => String(c.id)}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 16 }}>
            <ScreenHeader back title={t("클래스")} headline={{ soft: t("셰프와 장인에게"), strong: t("차근차근 배워요") }} />
            {list.loading ? <Skeleton height={100} /> : null}
            {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : null}
            {list.data && !list.data.length ? <EmptyState title={t("아직 열린 클래스가 없어요")} /> : null}
          </View>
        }
      />
      {top.button(insets.bottom + 20)}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, padding: 12, borderRadius: radius.card, alignItems: "center", borderWidth: 1 },
  cover: { width: 88, height: 88 },
});
