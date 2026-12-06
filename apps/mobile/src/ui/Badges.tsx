import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { t, won, type RecipeCard } from "@sotdam/shared";
import { allergenLabel, dietLabel } from "@/lib/labels";
import { Text } from "./Text";
import { glass, r5, usePalette } from "./theme";

/** 작은 알약 이름표(면 대신 1px 실선). */
export function Pill({ label, strong }: { label: string; strong?: boolean }) {
  const p = usePalette();
  return (
    <View style={[styles.pill, strong ? { backgroundColor: p.accentSoft, borderColor: p.accent } : glass(p)]}>
      <Text variant="caption" color={strong ? p.accent : p.muted} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** 카드용: 1인분 재료비(추정) · 식단 1개 · 알레르기 요약. */
export const RecipeBadges = memo(function RecipeBadges({ r, compact }: { r: RecipeCard & { costTotalKrw?: number }; compact?: boolean }) {
  const out: { k: string; label: string; strong?: boolean }[] = [];
  if (r.costTotalKrw) out.push({ k: "total", label: t("재료비 {price} 추정", { price: won(r.costTotalKrw) }) });
  else if (r.costPerServingKrw) out.push({ k: "cost", label: t("1인분 {price} 추정", { price: won(r.costPerServingKrw) }) });
  if (r.diets?.length) out.push({ k: "diet", label: dietLabel[r.diets[0]], strong: true });
  if (r.allergens?.length && !compact) {
    const first = allergenLabel[r.allergens[0]];
    out.push({ k: "al", label: r.allergens.length > 1 ? t("알레르기 {first} 외 {n}", { first, n: r.allergens.length - 1 }) : t("알레르기 {first}", { first }) });
  }
  if (!out.length) return null;
  return (
    <View style={styles.row} accessibilityLabel={out.map((x) => x.label).join(", ")}>
      {out.map((x) => (
        <Pill key={x.k} label={x.label} strong={x.strong} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  pill: { borderWidth: 1, borderRadius: r5.pill, paddingHorizontal: 10, paddingVertical: 2 },
});
