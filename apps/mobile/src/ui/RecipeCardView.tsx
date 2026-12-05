import { memo, useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { countryName, levelLabel, won, type AdSlot, type RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { minutesLabel } from "@/lib/recipes";
import { useToggleSave } from "@/lib/saveRecipe";
import { flavorLabel } from "@/lib/v4labels";
import { Cover } from "./Cover";
import { RecipeBadges } from "./Badges";
import { Text } from "./Text";
import { fonts, glass, r5, softShadow, usePalette } from "./theme";
import { SponsorBadge } from "./V4";
import { IconCircle, TimePill } from "./V5";

/** 카드 아래 정보 판의 한 줄 설명: 맛·특징(있으면) 또는 나라·난이도. */
export function recipeDescriptor(r: RecipeCard) {
  const flavors = (r.flavors ?? []).slice(0, 2).map((f) => flavorLabel[f]).filter(Boolean);
  return flavors.length ? flavors.join(", ") : `${countryName[r.country] ?? r.country} · ${levelLabel[r.level]}`;
}

const openRecipe = (id: number) => router.push({ pathname: "/recipe/[id]", params: { id: String(id) } });

/** 격자 레시피 카드(v5, 2열): 이름 두 줄 + 원형 하트 · 가운데 사진(안쪽 8, 모서리 22) · 아래 흰 정보 판. */
export const RecipeCardView = memo(function RecipeCardView({ r }: { r: RecipeCard }) {
  const p = usePalette();
  const open = useCallback(() => openRecipe(r.id), [r.id]);
  const { saved, toggle } = useToggleSave(r);
  const desc = recipeDescriptor(r);
  const meta = `${countryName[r.country] ?? r.country} · ${minutesLabel(r.minutes)} · ${levelLabel[r.level]}`;
  return (
    <View style={[styles.card, glass(p), softShadow]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${r.sponsor ? `광고, ${r.sponsor.brand} 협찬, ` : ""}${r.title}, ${meta}${r.access !== "FREE" ? ", 잠김" : ""}`}
        style={({ pressed }) => [styles.press, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Text variant="bodyBold" numberOfLines={2} style={styles.title}>
          {r.title}
        </Text>
        <View>
          <Cover uri={r.coverUrl} category={r.category} style={styles.cover} rounded={r5.small} />
          {r.access !== "FREE" ? (
            <View style={[styles.lock, { backgroundColor: p.primaryBg }]}>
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
        </View>
        <View style={[styles.info, { backgroundColor: p.glassStrong }]}>
          <Text variant="caption" style={styles.desc} numberOfLines={1}>
            {desc}
          </Text>
          <Text variant="caption" color={p.muted} numberOfLines={1}>
            {minutesLabel(r.minutes)}
          </Text>
          {r.haveCount !== undefined ? (
            <Text variant="caption" color={p.dark ? "#8fcca5" : p.olive} numberOfLines={1}>
              {r.totalIngredients}개 중 {r.haveCount}개 있어요
            </Text>
          ) : null}
        </View>
        <RecipeBadges r={r} compact />
      </Pressable>
      <View style={styles.heart}>
        <IconCircle icon={saved ? "heart" : "heart-outline"} label={saved ? `${r.title} 저장 취소` : `${r.title} 저장`} onPress={toggle} size={40} tone="white" />
      </View>
    </View>
  );
});

/** 큰 레시피 카드(v5 홈 대표·인기): 사진 꽉 채움, 왼쪽 위 시간, 오른쪽 위 별점, 아래 흰 정보 판. */
export const RecipeHeroCard = memo(function RecipeHeroCard({ r, width }: { r: RecipeCard; width: number }) {
  const p = usePalette();
  const open = useCallback(() => openRecipe(r.id), [r.id]);
  const rating = r.rating ? r.rating.toFixed(1) : null;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${r.sponsor ? `광고, ${r.sponsor.brand} 협찬, ` : ""}${r.title}, ${minutesLabel(r.minutes)}${rating ? `, 별점 ${rating}` : ""}${r.access !== "FREE" ? ", 잠김" : ""}`}
      style={({ pressed }) => [styles.hero, { width, borderColor: p.glassLine, opacity: pressed ? 0.9 : 1 }, softShadow]}
    >
      <Cover uri={r.coverUrl} category={r.category} style={StyleSheet.absoluteFill} rounded={r5.card} />
      <View style={styles.heroTop} pointerEvents="none">
        <TimePill label={minutesLabel(r.minutes)} />
        {rating ? <TimePill label={rating} icon="star-outline" tone="white" /> : null}
      </View>
      <View style={styles.heroBottom} pointerEvents="none">
        {r.sponsor ? <SponsorBadge sponsor={r.sponsor} overlay /> : null}
        {r.access !== "FREE" ? (
          <View style={[styles.lockInline, { backgroundColor: p.primaryBg }]}>
            <Ionicons name="lock-closed" size={12} color={p.primaryText} />
            <Text variant="caption" color={p.primaryText}>
              {r.access === "PAID" && r.priceKrw ? won(r.priceKrw) : "구독"}
            </Text>
          </View>
        ) : null}
        <View style={[styles.heroInfo, { backgroundColor: p.glassStrong }]}>
          <Text variant="h2" numberOfLines={2}>
            {r.title}
          </Text>
          <Text variant="caption" color={p.muted} numberOfLines={1}>
            {recipeDescriptor(r)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

/** 광고 카드: 항상 '광고' 표기. */
export const AdCardView = memo(function AdCardView({ ad }: { ad: AdSlot }) {
  const p = usePalette();
  const onPress = useCallback(() => {
    api.ads.click(ad.impressionId).catch(() => undefined);
    if (ad.landingRecipeId) openRecipe(ad.landingRecipeId);
  }, [ad]);
  return (
    <View style={[styles.card, glass(p), softShadow]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`광고, ${ad.advertiser}, ${ad.title}`} style={styles.press}>
        <Text variant="bodyBold" numberOfLines={2} style={[styles.title, { paddingRight: 0 }]}>
          {ad.title}
        </Text>
        <View>
          <Cover uri={ad.imageUrl} style={styles.cover} rounded={r5.small} />
          <View style={styles.adLabel}>
            <Text variant="caption" color="#111413" style={{ fontFamily: fonts.bold }}>
              {ad.label ?? "광고"}
            </Text>
          </View>
        </View>
        <View style={[styles.info, { backgroundColor: p.glassStrong }]}>
          <Text variant="caption" style={styles.desc} numberOfLines={1}>
            광고 · {ad.advertiser}
          </Text>
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: r5.card, padding: 8 },
  press: { gap: 8 },
  title: { minHeight: 48, paddingLeft: 8, paddingTop: 6, paddingRight: 44 },
  heart: { position: "absolute", top: 8, right: 8 },
  cover: { width: "100%", aspectRatio: 1.1 },
  info: { borderRadius: r5.small - 4, paddingHorizontal: 12, paddingVertical: 9, gap: 1 },
  desc: { fontFamily: fonts.bold },
  lock: { position: "absolute", top: 8, left: 8, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  sponsor: { position: "absolute", left: 6, right: 6, bottom: 6 },
  adLabel: { position: "absolute", top: 8, right: 8, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2, backgroundColor: "rgba(255,255,255,0.92)" },
  hero: { aspectRatio: 0.78, borderRadius: r5.card, overflow: "hidden", borderWidth: 4, justifyContent: "space-between" },
  heroTop: { flexDirection: "row", justifyContent: "space-between", padding: 10 },
  heroBottom: { padding: 10, gap: 6, alignItems: "flex-start" },
  lockInline: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  heroInfo: { alignSelf: "stretch", borderRadius: r5.small, padding: 14, gap: 2 },
});
