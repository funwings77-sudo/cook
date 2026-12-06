import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { intlLocale, levelLabel, t, won } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { visibleCards } from "@/lib/recipes";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { CardGrid } from "@/ui/CardGrid";
import { Cover } from "@/ui/Cover";
import { Screen, Section } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 크리에이터 페이지: 소개 · 팔로우 · 레시피 · 클래스. */
export default function CreatorPage() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const res = useAsync(() => api.creators.page(handle), [handle, user?.id]);
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (res.data) {
      setFollowing(res.data.following);
      setFollowers(res.data.followers);
    }
  }, [res.data]);

  const c = res.data;
  if (!c) return <Screen back title={t("크리에이터")}>{res.loading ? <Skeleton height={220} /> : <ErrorState error={res.error} onRetry={res.reload} />}</Screen>;
  const me = user?.id === c.creator.id;

  const toggle = async () => {
    if (!requireLogin(t("팔로우하려면 로그인이 필요해요."))) return;
    setBusy(true);
    setMsg(null);
    const next = !following;
    setFollowing(next);
    setFollowers((n) => n + (next ? 1 : -1));
    try {
      if (next) await api.creators.follow(c.creator.id);
      else await api.creators.unfollow(c.creator.id);
      haptic.tap();
    } catch (e) {
      setFollowing(!next);
      setFollowers((n) => n + (next ? -1 : 1));
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen back title={t("크리에이터")} headline={{ soft: `@${c.creator.handle}`, strong: c.creator.displayName }} onRefresh={res.reload} refreshing={false}>
      <View style={styles.head}>
        <View style={[styles.avatar, { backgroundColor: p.surface }]}>
          {c.creator.avatarUrl ? <Image source={{ uri: c.creator.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Text variant="title">{c.creator.displayName.slice(0, 1)}</Text>}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyBold">{c.creator.kind === "SYSTEM" ? t("솥담 공개 레시피") : c.creator.verified ? t("인증 크리에이터") : t("크리에이터")}</Text>
          {c.creator.kind === "SYSTEM" ? (
            <Text variant="caption" color={p.muted}>
              {t("공공데이터·퍼블릭 도메인 레시피를 모아 둔 곳이에요")}
            </Text>
          ) : null}
          {c.creator.kind === "BUSINESS" ? (
            <Text variant="caption" color={p.muted}>
              {t("사업자")}
            </Text>
          ) : null}
        </View>
      </View>
      {c.bio ? <Text variant="body">{c.bio}</Text> : null}
      <View style={[styles.stats, glass(p)]}>
        <Stat label={t("팔로워")} value={followers} />
        <Stat label={t("레시피")} value={c.recipeCount} />
        <Stat label={t("답변한 상담")} value={c.guidesAnswered} />
      </View>
      {!me && c.creator.kind !== "SYSTEM" ? (
        following ? (
          <SecondaryButton label={t("팔로우 중")} icon="checkmark" onPress={toggle} disabled={busy} />
        ) : (
          <PrimaryButton label={t("팔로우")} onPress={toggle} loading={busy} />
        )
      ) : null}
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}

      <Section title={t("레시피")}>
        {c.recipes.length ? <CardGrid items={visibleCards(c.recipes, adult, true)} /> : <EmptyState title={t("아직 레시피가 없어요")} />}
      </Section>
      {c.classes.length ? (
        <Section title={t("클래스")}>
          {c.classes.map((k) => (
            <Pressable
              key={k.id}
              onPress={() => router.push({ pathname: "/classes/[id]", params: { id: String(k.id) } })}
              accessibilityRole="button"
              style={[styles.class, glass(p)]}
            >
              <Cover uri={k.coverUrl} style={styles.classImg} rounded={12} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold" numberOfLines={2}>
                  {k.title}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {t("{n}강", { n: k.lessons })} · {levelLabel[k.level]} · {k.includedInMaster ? t("마스터 포함") : won(k.priceKrw)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={p.muted} />
            </Pressable>
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text variant="h2">{value.toLocaleString(intlLocale())}</Text>
      <Text variant="caption" color={p.muted}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 72, height: 72, borderRadius: 36, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  stats: { flexDirection: "row", borderWidth: 1, borderRadius: radius.card, paddingVertical: 12 },
  class: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: radius.small, padding: 10, minHeight: size.buttonH },
  classImg: { width: 64, height: 48 },
});
