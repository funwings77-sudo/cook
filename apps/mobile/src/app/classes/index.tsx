import { useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { levelLabel, won, type ClassCourse } from "@sotdam/shared";
import { api } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { useAsync } from "@/lib/useAsync";
import { IconButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, space, usePalette } from "@/ui/theme";

export default function Classes() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const list = useAsync(() => api.classes.list(), []);

  const renderItem = useCallback(
    ({ item }: { item: ClassCourse }) => (
      <Pressable
        onPress={() => router.push({ pathname: "/classes/[id]", params: { id: String(item.id) } })}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, { borderColor: p.line, opacity: pressed ? 0.8 : 1 }]}
      >
        <Cover uri={item.coverUrl} style={styles.cover} rounded={16} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyBold" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="caption" color={p.muted}>
            {item.creator.displayName} · {item.lessons}강 · {minutesLabel(item.minutes)} · {levelLabel[item.level]}
          </Text>
          <Text variant="caption">{item.includedInMaster ? "마스터 구독에 포함" : won(item.priceKrw)}</Text>
        </View>
      </Pressable>
    ),
    [p],
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top + 8 }}>
      <OfflineBanner />
      <FlashList
        data={list.data ?? []}
        renderItem={renderItem}
        keyExtractor={(c) => String(c.id)}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View style={{ gap: 8, paddingBottom: 16 }}>
            <IconButton icon="chevron-back" label="이전" onPress={() => router.back()} />
            <Text variant="serif" accessibilityRole="header">
              클래스
            </Text>
            <Text variant="body" color={p.muted}>
              크리에이터에게 차근차근 배워요.
            </Text>
            {list.loading ? <Skeleton height={100} /> : null}
            {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : null}
            {list.data && !list.data.length ? <EmptyState title="아직 열린 클래스가 없어요" /> : null}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, padding: 12, borderRadius: radius.card, alignItems: "center", borderWidth: 1 },
  cover: { width: 88, height: 88 },
});
