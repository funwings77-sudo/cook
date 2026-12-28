import { memo, useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useReducedMotion } from "react-native-reanimated";
import { ACCENT_SPOTS, dishArt, dishPattern, type Category, type DishInfo } from "@sotdam/shared";
import { Text } from "./Text";
import { usePalette } from "./theme";

const EMOJI: Record<Category, string> = { COOKING: "🍲", BAKING: "🥐", FERMENTATION: "🫙" };

/** 깨진/없는 사진 자리: 밝은 따뜻한 그라데이션(빈 회색 칸 금지). */
const WARM: Record<Category, string> = {
  COOKING: "radial-gradient(circle at 50% 40%, #fff6e3 0%, #fbe8c6 55%, #f3d6a2 100%)",
  BAKING: "radial-gradient(circle at 50% 40%, #fff4da 0%, #fae3b4 55%, #f0cf90 100%)",
  FERMENTATION: "radial-gradient(circle at 50% 40%, #f4f9ec 0%, #dfecd0 55%, #c9dfb4 100%)",
};

/** 사진이 있는 레시피만(홈 대표·인기 줄은 사진 없는 레시피를 쓰지 않는다 — DESIGN.md 11.2). */
export const hasPhoto = (r: { coverUrl?: string | null }) => !!r.coverUrl && r.coverUrl.trim().length > 0;

/**
 * 음식 사진(v6): API coverUrl만 쓴다(외부 사진 핫링크 금지).
 * 불러오는 동안 사진 평균색(dominantColor) 또는 따뜻한 크림색으로 채우고 0.3초 서서히 나타난다.
 * 사진이 없거나 깨지면 분류 그림 + 밝은 따뜻한 그라데이션.
 */
/** 앱은 배경 크기 지정이 없어 점무늬(1)는 빼고, 줄무늬·동심원만 그라데이션 앞에 깐다 */
function artBackground(art: { from: string; to: string; pattern: number }): string {
  const base = `radial-gradient(circle at 50% 42%, ${art.from} 0%, ${art.to} 78%)`;
  return art.pattern >= 2 ? `${dishPattern(art.pattern)}, ${base}` : base;
}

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
  // 사진이 없으면 늘 그림 표지(레시피가 아니면 분류 그림) — 밋밋한 빈 칸 금지
  const art = !showImg ? dishArt({ ...(dish ?? {}), category: dish?.category ?? cat }) : null;
  return (
    <View
      style={[
        { backgroundColor: showImg ? (placeholderColor ?? p.photo) : p.tileCream, borderRadius: rounded, overflow: "hidden" },
        !showImg && { backgroundImage: art ? artBackground(art) : WARM[cat] },
        style,
      ]}
    >
      {!showImg ? (
        <View style={[StyleSheet.absoluteFill, styles.center]} importantForAccessibility="no-hide-descendants">
          {/* 줄 높이는 글자 크기의 1.4배 — 안드로이드는 이보다 낮으면 이모지 아래가 잘린다 */}
          <Text style={art ? { fontSize: emojiSize * 1.5, lineHeight: emojiSize * 2.3, textShadowColor: "rgba(90,50,10,0.25)", textShadowOffset: { width: 0, height: 6 }, textShadowRadius: 14 } : { fontSize: 40, lineHeight: 56, opacity: 0.9 }}>{art ? art.emoji : EMOJI[cat]}</Text>
          {art?.accents.map((e, i) => (
            <Text key={e} style={{ position: "absolute", left: ACCENT_SPOTS[i].left as `${number}%`, top: ACCENT_SPOTS[i].top as `${number}%`, fontSize: emojiSize * 0.62, lineHeight: emojiSize * 0.88,
              transform: [{ translateX: -emojiSize * 0.31 }, { translateY: -emojiSize * 0.4 }, { rotate: ACCENT_SPOTS[i].rotate }], opacity: 0.9,
              textShadowColor: "rgba(90,50,10,0.25)", textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 8 }}>{e}</Text>
          ))}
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
