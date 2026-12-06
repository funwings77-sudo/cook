import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { countryName, t, type RankingEntry } from "@sotdam/shared";
import { minutesLabel } from "@/lib/recipes";
import { RecipeBadges } from "@/ui/Badges";
import { Cover } from "@/ui/Cover";
import { Text } from "@/ui/Text";
import { size, usePalette } from "@/ui/theme";

/** 랭킹 한 줄: 순위 · 순위 변화(▲▼·새로) · 표지 · 이름. */
export const RankRow = memo(function RankRow({ e }: { e: RankingEntry }) {
  const p = usePalette();
  const r = e.recipe;
  const delta = e.delta === null ? t("새로 올라왔어요") : e.delta > 0 ? t("{n}계단 올랐어요", { n: e.delta }) : e.delta < 0 ? t("{n}계단 내려갔어요", { n: -e.delta }) : t("그대로예요");
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } })}
      accessibilityRole="button"
      accessibilityLabel={t("{rank}위 {title}, {delta}", { rank: e.rank, title: r.title, delta })}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={styles.rank}>
        <Text variant="h2">{e.rank}</Text>
        {e.delta === null ? (
          <Text variant="caption" color={p.muted}>
            {t("새로")}
          </Text>
        ) : e.delta !== 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons name={e.delta > 0 ? "caret-up" : "caret-down"} size={12} color={p.muted} />
            <Text variant="caption" color={p.muted}>
              {Math.abs(e.delta)}
            </Text>
          </View>
        ) : (
          <Text variant="caption" color={p.muted}>
            –
          </Text>
        )}
      </View>
      <Cover uri={r.coverUrl} category={r.category} dish={r} emojiSize={22} style={styles.img} rounded={14} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyBold" numberOfLines={2}>
          {r.title}
        </Text>
        <Text variant="caption" color={p.muted} numberOfLines={1}>
          {countryName[r.country] ?? r.country} · {minutesLabel(r.minutes)} · {r.creator.displayName}
        </Text>
        <RecipeBadges r={r} compact />
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.buttonH },
  rank: { width: 32, alignItems: "center" },
  img: { width: 64, height: 64 },
});
