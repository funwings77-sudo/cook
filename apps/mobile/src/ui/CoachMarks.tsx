import { useState } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t, tk } from "@sotdam/shared";
import { setPrefs } from "@/lib/prefs";
import { Text } from "./Text";
import { ember, floatingShadow, radius } from "./theme";

const MARKS = [
  { tab: 0, text: tk("여기서 오늘 만들 요리를 골라요.") },
  { tab: 1, text: tk("이름이나 가진 재료로 찾아요. ㄱㅊ처럼 초성도 돼요.") },
  { tab: 2, text: tk("우리 집 재료로 만들 수 있는 요리를 찾아요.") },
  { tab: 3, text: tk("한 주 식단과 장볼 목록이 여기 있어요.") },
];

/** 처음 한 번, 탭 위에 말풍선 3개. 아무 곳이나 누르면 다음. */
export function CoachMarks() {
  const [i, setI] = useState(0);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const m = MARKS[i];
  // v6.1 떠 있는 탭: 막대(좌우 18 여백, 최대 404) 안 5칸 고르게, 가운데 정렬.
  const barW = Math.min(width - 36, 404);
  const start = (width - barW) / 2;
  const slot = (barW - 12) / 5;
  const centerX = start + 6 + slot * (m.tab + 0.5);
  const bubbleW = Math.min(280, width - 36);
  const bubbleLeft = Math.max(18, Math.min(width - 18 - bubbleW, centerX - bubbleW / 2));
  const next = () => (i < MARKS.length - 1 ? setI(i + 1) : setPrefs({ coachSeen: true }));
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => setPrefs({ coachSeen: true })}>
      <Pressable style={styles.backdrop} onPress={next} accessibilityRole="button" accessibilityLabel={t("{text} 눌러서 다음", { text: t(m.text) })}>
        <View style={{ position: "absolute", bottom: insets.bottom + 12 + 64 + 14, left: bubbleLeft, width: bubbleW }}>
          <View style={[styles.bubble, floatingShadow]}>
            <Text variant="bodyBold" color={ember.onAccent}>
              {t(m.text)}
            </Text>
            <Text variant="caption" color="rgba(255,255,255,0.88)">
              {i + 1} / {MARKS.length} · {i < MARKS.length - 1 ? t("눌러서 다음") : t("눌러서 시작")}
            </Text>
          </View>
          <View style={[styles.tail, { left: centerX - bubbleLeft - 10 }]} />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  bubble: { backgroundColor: ember.accent, borderRadius: radius.card, padding: 16, gap: 4 },
  tail: {
    position: "absolute",
    bottom: -10,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: ember.accent,
  },
});
