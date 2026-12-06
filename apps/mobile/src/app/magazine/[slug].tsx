import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import { api, errorKind } from "@/lib/api";
import { visibleCards } from "@/lib/recipes";
import { useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { CardGrid } from "@/ui/CardGrid";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen, Section } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 매거진 한 호: 잠긴 섹션은 제목만 보이고 구독 안내(페이월)로. */
export default function Issue() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const res = useAsync(() => api.magazine.get(slug), [slug, user?.id, user?.plan]);
  const m = res.data;
  if (!m) {
    return (
      <Screen back title={t("매거진")}>
        {res.loading ? <Skeleton height={300} /> : errorKind(res.error) === "notFound" ? <EmptyState icon="newspaper-outline" title={t("이 호를 찾을 수 없어요")} /> : <ErrorState error={res.error} onRetry={res.reload} />}
      </Screen>
    );
  }
  // 잠긴 호: FREE는 첫 섹션만 읽고, 나머지는 제목만 보여 준다.
  const sections = m.sections.map((s, i) => ({ ...s, lockedHere: m.locked && i > 0 }));
  const goPaywall = () => router.push({ pathname: "/paywall", params: { reason: "magazine" } });
  return (
    <Screen back title={t("매거진")} headline={{ soft: m.month, strong: m.title }} footer={m.locked ? <PrimaryButton label={t("구독하고 끝까지 읽기")} onPress={goPaywall} /> : undefined}>
      <Cover uri={m.coverUrl} style={styles.cover} rounded={radius.card} />
      <Text variant="body">{m.intro}</Text>
      {sections.map((s, i) =>
        s.lockedHere ? (
          <Pressable
            key={i}
            onPress={goPaywall}
            accessibilityRole="button"
            accessibilityLabel={`${s.heading}, ${t("잠김. 구독하면 읽을 수 있어요")}`}
            style={[styles.locked, glass(p)]}
          >
            <Ionicons name="lock-closed" size={20} color={p.text} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyBold">{s.heading}</Text>
              <Text variant="caption" color={p.muted}>
                {t("구독하면 읽을 수 있어요")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={p.muted} />
          </Pressable>
        ) : (
          <Section key={i} title={s.heading}>
            <Text variant="body">{s.body}</Text>
            {s.recipes.length ? <CardGrid items={visibleCards(s.recipes, adult, true)} /> : null}
            {s.guideSlugs.length ? (
              <View style={styles.wrap}>
                {s.guideSlugs.map((g) => (
                  <SecondaryButton key={g} label={t("함께 읽기")} icon="book-outline" onPress={() => router.push({ pathname: "/guides/[slug]", params: { slug: g } })} />
                ))}
              </View>
            ) : null}
          </Section>
        ),
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { width: "100%", aspectRatio: 16 / 9 },
  locked: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 16, minHeight: size.buttonH },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
