import { memo } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import type { Category } from "@sotdam/shared";
import { Text } from "./Text";
import { usePalette } from "./theme";

const EMOJI: Record<Category, string> = { COOKING: "🍲", BAKING: "🥐", FERMENTATION: "🫙" };

/** 표지: API coverUrl만 쓴다(외부 사진 핫링크 금지). 없으면 차분한 자리표시. */
export const Cover = memo(function Cover({
  uri,
  category,
  style,
  rounded = 0,
}: {
  uri?: string | null;
  category?: Category;
  style?: StyleProp<ViewStyle>;
  rounded?: number;
}) {
  const p = usePalette();
  const tile = category === "BAKING" ? p.tileButter : category === "FERMENTATION" ? p.tileSage : p.tileCream;
  return (
    <View style={[{ backgroundColor: tile, borderRadius: rounded, overflow: "hidden" }, style]}>
      <View style={[StyleSheet.absoluteFill, styles.center]} importantForAccessibility="no-hide-descendants">
        <Text style={{ fontSize: 40 }}>{EMOJI[category ?? "COOKING"]}</Text>
      </View>
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={180}
          recyclingKey={uri}
          accessibilityIgnoresInvertColors
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({ center: { alignItems: "center", justifyContent: "center" } });
