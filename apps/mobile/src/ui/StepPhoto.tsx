import { useState } from "react";
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { color, type Category, type DishInfo } from "@sotdam/shared";
import { Cover } from "./Cover";
import { Text } from "./Text";

/**
 * 요리하기의 실제 사진(DESIGN §22.1): 자르지 않고 원본 비율 그대로.
 * 원본이 작은 사진은 두 배까지만 키운다(그 이상은 흐려진다). 못 여는 사진은 그림 표지로. 웹 StepPhoto 와 같은 규칙.
 */
export function StepPhoto({ uri, label, category, dish, caption, style }: {
  uri: string; label: string; category: Category; dish: DishInfo; caption?: string; style?: StyleProp<ViewStyle>;
}) {
  const win = useWindowDimensions();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [broken, setBroken] = useState(false);
  const ratio = size ? size.width / size.height : 3 / 2;
  const maxWidth = Math.min(size ? size.width * 2 : Infinity, win.height * 0.52 * ratio);
  return (
    <View style={[styles.box, broken && styles.fallback, style]}>
      {broken ? <Cover category={category} dish={dish} emojiSize={44} style={StyleSheet.absoluteFill} /> : (
        <Image source={{ uri }} accessibilityLabel={label} contentFit="contain" transition={200}
          onLoad={(e) => { if (e.source.width > 0 && e.source.height > 0) setSize({ width: e.source.width, height: e.source.height }); }}
          onError={() => setBroken(true)}
          style={{ width: "100%", maxWidth, aspectRatio: ratio }} />
      )}
      {caption ? <View style={styles.tag}><Text variant="caption" color="#fff">{caption}</Text></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%", alignItems: "center", borderRadius: 22, overflow: "hidden", marginBottom: 20, backgroundColor: color.cookCard },
  fallback: { aspectRatio: 16 / 9 },
  tag: { position: "absolute", left: 8, bottom: 8, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
});
