import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { won, type RecipeCard } from "@sotdam/shared";
import { allergenLabel, dietLabel } from "@/lib/labels";
import { Text } from "./Text";
import { radius, usePalette } from "./theme";

/** 작은 알약 이름표(면 대신 1px 실선). */
export function Pill({ label, strong }: { label: string; strong?: boolean }) {
  const p = usePalette();
  return (
    <View style={[styles.pill, strong ? { backgroundColor: p.surface, borderColor: p.surface } : { borderColor: p.line }]}>
      <Text variant="caption" color={strong ? p.text : p.muted} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** 카드용: 1인분 재료비(추정) · 식단 1개 · 알레르기 요약. */
export const RecipeBadges = memo(function RecipeBadges({ r, compact }: { r: RecipeCard & { costTotalKrw?: number }; compact?: boolean }) {
  const out: { k: string; label: string; strong?: boolean }[] = [];
  if (r.costTotalKrw) out.push({ k: "total", label: `재료비 ${won(r.costTotalKrw)} 추정` });
  else if (r.costPerServingKrw) out.push({ k: "cost", label: `1인분 ${won(r.costPerServingKrw)} 추정` });
  if (r.diets?.length) out.push({ k: "diet", label: dietLabel[r.diets[0]], strong: true });
  if (r.allergens?.length && !compact) {
    const first = allergenLabel[r.allergens[0]];
    out.push({ k: "al", label: `알레르기 ${first}${r.allergens.length > 1 ? ` 외 ${r.allergens.length - 1}` : ""}` });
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
  pill: { borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: 8, paddingVertical: 1 },
});
