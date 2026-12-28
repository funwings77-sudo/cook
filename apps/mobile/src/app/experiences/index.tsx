import { useCallback, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { regionLabel, t, won, type Experience } from "@sotdam/shared";
import { api } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { useIsAdult } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { Cover } from "@/ui/Cover";
import { useScrollTop } from "@/ui/ScrollTop";
import { ScreenHeader } from "@/ui/Screen";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, skyBg, space, usePalette } from "@/ui/theme";

export default function Experiences() {
  const p = usePalette();
  const top = useScrollTop();
  const insets = useSafeAreaInsets();
  const adult = useIsAdult();
  const list = useAsync(() => api.experiences.list(), [adult]);
  const items = useMemo(() => (list.data ?? []).filter((e) => adult || !e.adultOnly), [list.data, adult]);

  const renderItem = useCallback(
    ({ item }: { item: Experience }) => (
      <Pressable
        onPress={() => router.push({ pathname: "/experiences/[id]", params: { id: String(item.id) } })}
        accessibilityRole="button"
        style={[styles.card, glass(p)]}
      >
        <Cover uri={item.coverUrl} style={styles.cover} rounded={16} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyBold" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="caption" color={p.muted}>
            {regionLabel(item.region)} · {minutesLabel(item.minutes)}
          </Text>
          <Text variant="caption">{t("1명 {amount}", { amount: won(item.priceKrw) })}</Text>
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
        data={items}
        renderItem={renderItem}
        keyExtractor={(e) => String(e.id)}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 16 }}>
            <ScreenHeader back title={t("체험")} headline={{ soft: t("스튜디오와 양조장에서"), strong: t("직접 해 봐요") }} />
            {list.loading ? <Skeleton height={100} /> : null}
            {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : null}
            {list.data && !items.length ? <EmptyState icon="ticket-outline" title={t("지금 예약할 수 있는 체험이 없어요")} /> : null}
          </View>
        }
      />
      {top.button(insets.bottom + 20)}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, padding: 12, borderRadius: radius.card, alignItems: "center" },
  cover: { width: 88, height: 88 },
});
