import { memo, useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { countryName, levelLabel, won, type AdSlot, type RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { Cover } from "./Cover";
import { RecipeBadges } from "./Badges";
import { Text } from "./Text";
import { radius, usePalette } from "./theme";
import { SponsorBadge } from "./V4";

/** 레시피 카드(목록 재사용, 메모화). */
export const RecipeCardView = memo(function RecipeCardView({ r }: { r: RecipeCard }) {
  const p = usePalette();
  const open = useCallback(() => router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } }), [r.id]);
  const meta = `${countryName[r.country] ?? r.country} · ${minutesLabel(r.minutes)} · ${levelLabel[r.level]}`;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${r.sponsor ? `광고, ${r.sponsor.brand} 협찬, ` : ""}${r.title}, ${meta}${r.access !== "FREE" ? ", 잠김" : ""}`}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1 }]}
    >
      <Cover uri={r.coverUrl} category={r.category} style={styles.cover} rounded={radius.card} />
      {r.access !== "FREE" ? (
        <View style={[styles.badge, { backgroundColor: p.primaryBg }]}>
          <Ionicons name="lock-closed" size={12} color={p.primaryText} />
          <Text variant="caption" color={p.primaryText}>
            {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : "구독"}
          </Text>
        </View>
      ) : null}
      {r.sponsor ? (
        <View style={styles.sponsor} pointerEvents="none">
          <SponsorBadge sponsor={r.sponsor} overlay />
        </View>
      ) : null}
      <Text variant="bodyBold" numberOfLines={2}>
        {r.title}
      </Text>
      <Text variant="caption" color={p.muted} numberOfLines={1}>
        {meta}
      </Text>
      {r.haveCount !== undefined ? (
        <Text variant="caption" color={p.dark ? "#8fcca5" : p.olive}>
          {r.totalIngredients}개 중 {r.haveCount}개 있어요
        </Text>
      ) : null}
      <RecipeBadges r={r} />
    </Pressable>
  );
});

/** 광고 카드: 항상 '광고' 표기. */
export const AdCardView = memo(function AdCardView({ ad }: { ad: AdSlot }) {
  const p = usePalette();
  const onPress = useCallback(() => {
    api.ads.click(ad.impressionId).catch(() => undefined);
    if (ad.landingRecipeId) router.push({ pathname: "/recipe/[id]", params: { id: String(ad.landingRecipeId) } });
  }, [ad]);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`광고, ${ad.advertiser}, ${ad.title}`} style={styles.card}>
      <Cover uri={ad.imageUrl} style={styles.cover} rounded={radius.card} />
      <View style={[styles.adLabel, { backgroundColor: p.bg }]}>
        <Text variant="caption">{ad.label ?? "광고"}</Text>
      </View>
      <Text variant="bodyBold" numberOfLines={2}>
        {ad.title}
      </Text>
      <Text variant="caption" color={p.muted} numberOfLines={1}>
        광고 · {ad.advertiser}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { flex: 1, gap: 6 },
  cover: { width: "100%", aspectRatio: 1 },
  badge: { position: "absolute", top: 10, left: 10, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  sponsor: { position: "absolute", left: 8, right: 8, top: 0, aspectRatio: 1, justifyContent: "flex-end", paddingBottom: 8 },
  adLabel: { position: "absolute", top: 10, right: 10, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
});
