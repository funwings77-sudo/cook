import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { FERMENT_STYLES, type BatchKind, type BrewRecipe, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { BATCH_KINDS, batchEmoji, batchKindLabel } from "@/lib/labels";
import { useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { ALCOHOL_BATCH_KINDS } from "@/lib/v4labels";
import { SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 양조 레시피: 다른 사람이 공유한 발효·양조 기록을 찾아 내 새 병으로 복사. */
export default function BrewRecipes() {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const kinds = BATCH_KINDS.filter((k) => adult || !ALCOHOL_BATCH_KINDS.includes(k));
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<BatchKind>();
  const [sort, setSort] = useState<"POPULAR" | "NEW">("POPULAR");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<BrewRecipe[]>([]);
  useEffect(() => {
    const tm = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(tm);
  }, [text]);
  useEffect(() => setPage(0), [q, kind, sort]);
  const res = useAsync(
    async () => {
      const r = await api.brewRecipes.list({ q: q || undefined, kind, sort, page });
      setItems((l) => (page === 0 ? r.items : [...l, ...r.items]));
      return r;
    },
    [q, kind, sort, page, user?.id],
  );
  const shown = items.filter((r) => adult || !ALCOHOL_BATCH_KINDS.includes(r.kind));
  return (
    <Screen back title={t("양조 레시피")} headline={{ soft: t("다른 사람의 기록으로"), strong: t("나도 담가 봐요") }} subtitle={t("공유된 기록을 내 병으로 복사해 시작해요.")} onRefresh={() => (page === 0 ? res.reload() : setPage(0))} refreshing={false}>
      <Field placeholder={t("찾기 (예: 삼양주, 사과)")} value={text} onChangeText={setText} returnKeyType="search" accessibilityLabel={t("양조 레시피 찾기")} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hscroll}>
        <Chip label={t("모두")} selected={!kind} onPress={() => setKind(undefined)} />
        {kinds.map((k) => (
          <Chip key={k} label={batchKindLabel[k]} selected={kind === k} onPress={() => setKind(kind === k ? undefined : k)} />
        ))}
      </ScrollView>
      <View style={styles.wrap}>
        <Chip label={t("인기순")} selected={sort === "POPULAR"} onPress={() => setSort("POPULAR")} />
        <Chip label={t("새로 올라온 순")} selected={sort === "NEW"} onPress={() => setSort("NEW")} />
      </View>
      {res.loading && !items.length ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={90} />
          <Skeleton height={90} />
        </View>
      ) : res.error && !items.length ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : shown.length ? (
        <View style={{ gap: 10 }}>
          {shown.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => router.push({ pathname: "/brew-recipes/[id]", params: { id: String(r.id) } })}
              accessibilityRole="button"
              accessibilityLabel={t("{name}, {kind}, 좋아요 {likes}, 복사 {clones}", { name: r.name, kind: batchKindLabel[r.kind], likes: r.likes, clones: r.clones })}
              style={({ pressed }) => [styles.row, glass(p), { opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={{ fontSize: 30 }}>{batchEmoji(r.kind)}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyBold" numberOfLines={1}>
                  {r.name}
                </Text>
                <Text variant="caption" color={p.muted} numberOfLines={2}>
                  {r.summary}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {batchKindLabel[r.kind]}
                  {r.style ? `, ${t(FERMENT_STYLES.find((s) => s.code === r.style)?.name ?? r.style)}` : ""}
                  {r.abv ? `, ${t("약 {abv}%", { abv: r.abv })}` : ""}, {r.author.displayName}, {t("좋아요 {n}", { n: r.likes })}, {t("복사 {n}", { n: r.clones })}
                </Text>
              </View>
            </Pressable>
          ))}
          {res.data && items.length < res.data.total ? <SecondaryButton label={t("더 보기")} onPress={() => setPage((n) => n + 1)} /> : null}
        </View>
      ) : (
        <EmptyState icon="library-outline" title={t("맞는 레시피가 없어요")} body={t("발효 병 화면의 '레시피로 공유'로 내 기록을 처음 올려 보세요.")} />
      )}
      {!adult ? (
        <Text variant="caption" color={p.muted}>
          {t("술 레시피는 성인 확인을 한 사람에게만 보여요.")}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hscroll: { gap: 8, paddingRight: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { flexDirection: "row", gap: 12, alignItems: "center", borderWidth: 1, borderRadius: radius.card, padding: 14, minHeight: size.buttonH },
});
