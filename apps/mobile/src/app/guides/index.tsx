import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { regionLabel, t } from "@sotdam/shared";
import type { GuideType } from "@sotdam/shared";
import { api } from "@/lib/api";
import { GUIDE_TYPES, guideTypeLabel } from "@/lib/labels";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Cover } from "@/ui/Cover";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 가이드: 기법 · 손질 · 발효 기초 · 민속주(성인) · 안전. */
export default function Guides() {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const [type, setType] = useState<GuideType>();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const tm = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(tm);
  }, [text]);
  const res = useAsync(() => api.guides.list({ type, q: q || undefined }), [type, q, user?.id, adult]);
  const types = GUIDE_TYPES.filter((gt) => adult || gt !== "FOLK_DRINK");
  return (
    <Screen back title={t("가이드")} headline={{ soft: t("기법·손질·발효"), strong: t("기초부터 쉽게") }}>
      <Field placeholder={t("찾기 (예: 누룩, 칼질)")} value={text} onChangeText={setText} returnKeyType="search" accessibilityLabel={t("가이드 찾기")} />
      <View style={styles.wrap}>
        <Chip label={t("전체")} selected={!type} onPress={() => setType(undefined)} />
        {types.map((gt) => (
          <Chip key={gt} label={guideTypeLabel[gt]} selected={type === gt} onPress={() => setType(type === gt ? undefined : gt)} />
        ))}
      </View>
      {!adult ? <TextButton label={t("민속주 이야기는 성인 확인 뒤에 보여요")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요."), () => router.push("/adult-verify")) && router.push("/adult-verify")} /> : null}
      {res.loading && !res.data ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={88} />
          <Skeleton height={88} />
        </View>
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : res.data?.length ? (
        <View style={{ gap: 10 }}>
          {res.data
            .filter((g) => adult || g.type !== "FOLK_DRINK")
            .map((g) => (
              <Pressable
                key={g.slug}
                onPress={() => router.push({ pathname: "/guides/[slug]", params: { slug: g.slug } })}
                accessibilityRole="button"
                accessibilityLabel={`${guideTypeLabel[g.type]}, ${g.title}, ${t("{n}분", { n: g.minutes })}`}
                style={({ pressed }) => [styles.card, glass(p), { opacity: pressed ? 0.8 : 1 }]}
              >
                {g.coverUrl ? <Cover uri={g.coverUrl} style={styles.img} rounded={14} /> : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="caption" color={p.muted}>
                    {guideTypeLabel[g.type]}
                    {g.region ? ` · ${regionLabel(g.region)}` : ""} · {t("{n}분", { n: g.minutes })}
                  </Text>
                  <Text variant="bodyBold">{g.title}</Text>
                  <Text variant="caption" color={p.muted} numberOfLines={2}>
                    {g.summary}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={p.muted} />
              </Pressable>
            ))}
        </View>
      ) : (
        <EmptyState icon="book-outline" title={t("찾는 가이드가 없어요")} body={t("다른 낱말로 찾아볼까요?")} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 14, minHeight: size.buttonH },
  img: { width: 64, height: 64 },
});
