import { StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { regionLabel, serverWord, t } from "@sotdam/shared";
import { api, errorKind } from "@/lib/api";
import { guideTypeLabel } from "@/lib/labels";
import { visibleCards } from "@/lib/recipes";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { CardGrid } from "@/ui/CardGrid";
import { Cover } from "@/ui/Cover";
import { Screen, Section } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** 가이드 상세. 민속주(FOLK_DRINK)는 성인만 — 403 ADULT_REQUIRED면 성인 확인으로. */
export default function GuideDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const res = useAsync(() => api.guides.get(slug), [slug, user?.id, adult]);
  const g = res.data;
  if (!g) {
    const k = res.error ? errorKind(res.error) : null;
    return (
      <Screen back title={t("가이드")}>
        {res.loading ? (
          <Skeleton height={260} />
        ) : k === "adult" || k === "auth" ? (
          <EmptyState
            icon="wine-outline"
            title={t("성인만 볼 수 있는 이야기예요")}
            body={t("민속주 이야기는 성인 확인을 마친 계정에서만 보여요.")}
            action={<SecondaryButton label={t("성인 확인하기")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")} />}
          />
        ) : (
          <ErrorState error={res.error} onRetry={res.reload} />
        )}
      </Screen>
    );
  }
  const folk = g.type === "FOLK_DRINK";
  return (
    <Screen back title={t("가이드")} headline={{ soft: `${guideTypeLabel[g.type]}${g.region ? ` · ${regionLabel(g.region)}` : ""} · ${t("{n}분", { n: g.minutes })}`, strong: g.title }}>
      {g.coverUrl ? <Cover uri={g.coverUrl} style={{ width: "100%", aspectRatio: 1.6 }} rounded={radius.card} /> : null}
      <Text variant="body" color={p.muted}>
        {g.summary}
      </Text>
      {folk ? (
        <View style={[styles.notice, glass(p)]}>
          <Text variant="bodyBold">{t("읽기 전에")}</Text>
          <Text variant="body" color={p.muted}>
            {t("발효주·담금주 이야기만 다뤄요. 집에서 증류하는 방법은 다루지 않아요. 직접 빚은 술을 팔려면 주류 제조면허가 필요해요.")}
          </Text>
        </View>
      ) : null}
      {g.sections.map((s, i) => (
        <View key={`${s.heading}-${i}`} style={{ gap: 8 }}>
          <Text variant="h2" accessibilityRole="header">
            {s.heading}
          </Text>
          {s.imageUrl ? <Image source={{ uri: s.imageUrl }} style={styles.img} contentFit="cover" accessibilityLabel={s.heading} /> : null}
          <Text variant="body">{s.text}</Text>
          {s.tip ? (
            <View style={[styles.tip, { backgroundColor: p.surface }]}>
              <Ionicons name="bulb-outline" size={18} color={p.text} />
              <Text variant="body" style={{ flex: 1 }}>
                {s.tip}
              </Text>
            </View>
          ) : null}
          {s.videoUrl ? <SecondaryButton label={t("영상으로 보기")} icon="play-circle-outline" onPress={() => WebBrowser.openBrowserAsync(s.videoUrl!).catch(() => undefined)} /> : null}
        </View>
      ))}
      {g.relatedRecipes.length ? (
        <Section title={t("이 가이드로 만들 수 있어요")}>
          <CardGrid items={visibleCards(g.relatedRecipes, adult, true).slice(0, 4)} />
        </Section>
      ) : null}
      {g.sources.length ? (
        <Text variant="caption" color={p.muted}>
          {t("참고: {sources}", { sources: g.sources.map((s) => serverWord(s)).join(" · ") })}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 6 },
  img: { width: "100%", aspectRatio: 1.6, borderRadius: radius.small },
  tip: { flexDirection: "row", gap: 8, borderRadius: radius.small, padding: 12 },
});
