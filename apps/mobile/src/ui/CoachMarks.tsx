import { useState } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { setPrefs } from "@/lib/prefs";
import { Text } from "./Text";
import { color, floatingShadow, radius } from "./theme";

const MARKS = [
  { tab: 0, text: "여기서 오늘 만들 요리를 골라요." },
  { tab: 1, text: "이름이나 가진 재료로 찾아요. ㄱㅊ처럼 초성도 돼요." },
  { tab: 2, text: "가진 재료, 저장한 레시피, 장볼 목록이 여기 있어요." },
];

/** 처음 한 번, 탭 위에 말풍선 3개. 아무 곳이나 누르면 다음. */
export function CoachMarks() {
  const [i, setI] = useState(0);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const m = MARKS[i];
  // v5 떠 있는 탭: 가운데 정렬된 짧은 막대. 홈 탭(선택, 약 100px 알약) + 원형 탭 3개(52px), 사이 6px.
  const ON_W = 100;
  const barW = 6 + ON_W + 3 * (6 + 52) + 6;
  const left0 = (width - barW) / 2 + 6;
  const centerX = m.tab === 0 ? left0 + ON_W / 2 : left0 + ON_W + 6 + (m.tab - 1) * 58 + 26;
  const bubbleW = Math.min(280, width - 36);
  const bubbleLeft = Math.max(18, Math.min(width - 18 - bubbleW, centerX - bubbleW / 2));
  const next = () => (i < MARKS.length - 1 ? setI(i + 1) : setPrefs({ coachSeen: true }));
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => setPrefs({ coachSeen: true })}>
      <Pressable style={styles.backdrop} onPress={next} accessibilityRole="button" accessibilityLabel={`${m.text} 눌러서 다음`}>
        <View style={{ position: "absolute", bottom: insets.bottom + 16 + 64 + 14, left: bubbleLeft, width: bubbleW }}>
          <View style={[styles.bubble, floatingShadow]}>
            <Text variant="bodyBold" color={color.ink}>
              {m.text}
            </Text>
            <Text variant="caption" color={color.muted}>
              {i + 1} / {MARKS.length} · 눌러서 {i < MARKS.length - 1 ? "다음" : "시작"}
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
  bubble: { backgroundColor: color.saffron, borderRadius: radius.card, padding: 16, gap: 4 },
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
    borderTopColor: color.saffron,
  },
});
