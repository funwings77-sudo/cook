import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, usePalette } from "@/ui/theme";

/** 매거진: 달마다 나오는 읽을거리. 첫 섹션은 누구나, 나머지는 구독. */
export default function Magazine() {
  const p = usePalette();
  const res = useAsync(() => api.magazine.list(), []);
  return (
    <Screen back title={t("매거진")} headline={{ soft: t("달마다 보내는"), strong: t("제철 이야기") }} subtitle={t("제철 이야기와 레시피를 한 호에 묶었어요.")} onRefresh={res.reload} refreshing={false}>
      {res.loading && !res.data ? (
        <View style={{ gap: 12 }}>
          <Skeleton height={200} />
          <Skeleton height={200} />
        </View>
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : res.data?.length ? (
        <View style={{ gap: 16 }}>
          {res.data.map((m) => (
            <Pressable
              key={m.slug}
              onPress={() => router.push({ pathname: "/magazine/[slug]", params: { slug: m.slug } })}
              accessibilityRole="button"
              accessibilityLabel={`${m.month}, ${m.title}`}
              style={({ pressed }) => [{ gap: 6, opacity: pressed ? 0.85 : 1 }]}
            >
              <Cover uri={m.coverUrl} style={styles.cover} rounded={radius.card} />
              <Text variant="caption" color={p.muted}>
                {m.month}
              </Text>
              <Text variant="h2">{m.title}</Text>
              <Text variant="body" color={p.muted} numberOfLines={2}>
                {m.intro}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <EmptyState icon="newspaper-outline" title={t("아직 나온 호가 없어요")} body={t("새 호가 나오면 알림으로 알려 드려요.")} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { width: "100%", aspectRatio: 16 / 9 },
});
