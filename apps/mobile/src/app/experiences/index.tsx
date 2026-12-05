import { useCallback, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { won, type Experience } from "@sotdam/shared";
import { api } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { useIsAdult } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { IconButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, space, usePalette } from "@/ui/theme";

export default function Experiences() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const adult = useIsAdult();
  const list = useAsync(() => api.experiences.list(), [adult]);
  const items = useMemo(() => (list.data ?? []).filter((e) => adult || !e.adultOnly), [list.data, adult]);

  const renderItem = useCallback(
    ({ item }: { item: Experience }) => (
      <Pressable
        onPress={() => router.push({ pathname: "/experiences/[id]", params: { id: String(item.id) } })}
        accessibilityRole="button"
        style={[styles.card, { borderColor: p.line, borderWidth: 1 }]}
      >
        <Cover uri={item.coverUrl} style={styles.cover} rounded={16} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyBold" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="caption" color={p.muted}>
            {item.region} · {minutesLabel(item.minutes)}
          </Text>
          <Text variant="caption">1명 {won(item.priceKrw)}</Text>
        </View>
      </Pressable>
    ),
    [p],
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top + 8 }}>
      <OfflineBanner />
      <FlashList
        data={items}
        renderItem={renderItem}
        keyExtractor={(e) => String(e.id)}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View style={{ gap: 8, paddingBottom: 16 }}>
            <IconButton icon="chevron-back" label="이전" onPress={() => router.back()} />
            <Text variant="title" accessibilityRole="header">
              체험 예약
            </Text>
            <Text variant="body" color={p.muted}>
              쿠킹 스튜디오와 양조장에서 직접 해 봐요.
            </Text>
            {list.loading ? <Skeleton height={100} /> : null}
            {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : null}
            {list.data && !items.length ? <EmptyState icon="ticket-outline" title="지금 예약할 수 있는 체험이 없어요" /> : null}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, padding: 12, borderRadius: radius.card, alignItems: "center" },
  cover: { width: 88, height: 88 },
});
