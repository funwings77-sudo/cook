import { memo, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useReducedMotion } from "react-native-reanimated";
import { dishArt, type Category, type DishInfo } from "@sotdam/shared";
import { Glyph } from "./Icon";
import { usePalette } from "./theme";

/** 사진이 있는 레시피만(홈 대표·인기 줄은 사진 없는 레시피를 쓰지 않는다 — DESIGN.md 11.2). */
export const hasPhoto = (r: { coverUrl?: string | null }) => !!r.coverUrl && r.coverUrl.trim().length > 0;

/**
 * 음식 사진(v6): API coverUrl만 쓴다(외부 사진 핫링크 금지).
 * 불러오는 동안 사진 평균색(dominantColor) 또는 따뜻한 크림색으로 채우고 0.3초 서서히 나타난다.
 * 사진이 없거나 깨지면 옅은 회색 면 + 요리에 맞는 선 아이콘(DESIGN §28).
 */
export const Cover = memo(function Cover({
  uri,
  category,
  style,
  rounded = 0,
  placeholderColor,
  position = "center",
  dish,
  emojiSize = 40,
}: {
  uri?: string | null;
  category?: Category;
  style?: StyleProp<ViewStyle>;
  rounded?: number;
  /** 서버가 주는 사진 평균색(있으면) */
  placeholderColor?: string;
  /** 음식이 가운데 오게: 기본 가운데(상세 위쪽은 "top"이 아닌 가운데 55% 근처) */
  position?: "center" | "top";
  /** 레시피면 넘긴다: 사진이 없을 때 요리 이름·종류에 맞춘 그림 표지(dishArt) */
  dish?: DishInfo;
  emojiSize?: number;
}) {
  const p = usePalette();
  const reduce = useReducedMotion();
  const [broken, setBroken] = useState<string | null>(null);
  const cat = category ?? "COOKING";
  const showImg = !!uri && broken !== uri;
  // 사진이 없으면 늘 요리에 맞는 선 아이콘
  const art = !showImg ? dishArt({ ...(dish ?? {}), category: dish?.category ?? cat }) : null;
  return (
    <View
      style={[{ backgroundColor: showImg ? (placeholderColor ?? p.photo) : p.surface, borderRadius: rounded, overflow: "hidden" }, style]}
    >
      {!showImg ? (
        <View style={[StyleSheet.absoluteFill, styles.center]} importantForAccessibility="no-hide-descendants">
          <Glyph e={art?.emoji} size={Math.round(emojiSize * 0.85)} fallback="pot" />
        </View>
      ) : (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={position === "top" ? "top" : { top: "55%", left: "50%" }}
          cachePolicy="memory-disk"
          transition={reduce ? 0 : 300}
          recyclingKey={uri}
          onError={() => setBroken(uri ?? null)}
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({ center: { alignItems: "center", justifyContent: "center" } });
