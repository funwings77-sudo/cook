import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import type { ImageCredit } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";

const kindLabel: Record<ImageCredit["kind"], string> = { RECIPE: "레시피", CLASS: "클래스", GUIDE: "가이드", PRODUCT: "마켓 상품" };

const open = (url: string | null) => {
  if (url) Linking.openURL(url).catch(() => undefined);
};

/** 사진 출처: 시드 사진의 작가·라이선스·원본 링크(CC BY·BY-SA 표기 의무). */
export default function Credits() {
  const p = usePalette();
  const list = useAsync(() => api.credits.images(), []);
  return (
    <Screen back title="사진 출처" headline={{ soft: "빌려 온 사진의", strong: "출처를 밝혀요" }} onRefresh={list.reload} refreshing={false}>
      <Text variant="caption" color={p.muted}>Wikimedia Commons에 자유 라이선스로 공개된 사진이에요. 눌러서 원본과 라이선스를 볼 수 있어요.</Text>
      {list.loading && !list.data ? (
        <View style={{ gap: 12 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={72} />)}</View>
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data?.length ? (
        <EmptyState icon="images-outline" title="표시할 사진 출처가 없어요" />
      ) : (
        <View>
          {list.data.map((c) => (
            <View key={`${c.kind}:${c.key}`} style={[styles.row, glass(p)]}>
              <Image source={{ uri: c.imageUrl }} style={[styles.thumb, { backgroundColor: p.surface }]} contentFit="cover" accessibilityIgnoresInvertColors />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="caption" color={p.muted}>{kindLabel[c.kind]}</Text>
                <Pressable onPress={() => open(c.sourceUrl)} accessibilityRole="link" hitSlop={8} style={styles.link}>
                  <Text variant="bodyBold" numberOfLines={2} style={{ textDecorationLine: "underline" }}>{c.title}</Text>
                </Pressable>
                <Pressable onPress={() => open(c.licenseUrl)} disabled={!c.licenseUrl} accessibilityRole="link" hitSlop={8} style={styles.link}>
                  <Text variant="caption" color={p.muted}>
                    작가 {c.author} · {c.license}{c.note ? ` · ${c.note}` : ""}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: "center" },
  thumb: { width: 72, height: 56, borderRadius: 12 },
  link: { minHeight: 32, justifyContent: "center" },
});
