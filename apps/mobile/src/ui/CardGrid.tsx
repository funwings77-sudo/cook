import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { isAd, type FeedItem } from "@/lib/recipes";
import { AdCardView, RecipeCardView } from "./RecipeCardView";

/** 짧은 목록(6개 이하)용 2열 격자 — 스크롤 화면 안에 넣는다. 긴 목록은 FlashList를 쓴다. */
export const CardGrid = memo(function CardGrid({ items }: { items: FeedItem[] }) {
  const rows: FeedItem[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={styles.wrap}>
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((it) => (
            <View key={isAd(it) ? `ad-${it.impressionId}` : it.id} style={styles.cell}>
              {isAd(it) ? <AdCardView ad={it} /> : <RecipeCardView r={it} />}
            </View>
          ))}
          {row.length === 1 ? <View style={styles.cell} /> : null}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 18 },
  row: { flexDirection: "row", gap: 12 },
  cell: { flex: 1 },
});
