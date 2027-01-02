import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { Ionicons } from "@/ui/Icon";
import { t } from "@sotdam/shared";
import { Text } from "./Text";
import { fonts, press, usePalette } from "./theme";

/**
 * 한 화면 가까이 내려가면 오른쪽 아래에 뜨는 'TOP' 버튼(웹과 같은 규칙).
 * ScrollView · FlashList 어디든: ref 와 scrollProps 를 목록에 주고, 같은 부모의 마지막에 button(아래 여백)을 그린다.
 */
export function useScrollTop() {
  // ScrollView(scrollTo) · FlashList(scrollToOffset) 를 함께 받는다
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const { height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const p = usePalette();
  const [show, setShow] = useState(false);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => setShow(e.nativeEvent.contentOffset.y > height * 0.8), [height]);
  const toTop = () => {
    const animated = !reduce;
    if (ref.current?.scrollToOffset) ref.current.scrollToOffset({ offset: 0, animated });
    else ref.current?.scrollTo?.({ y: 0, animated });
  };
  const button = (bottom: number) =>
    show ? (
      <Pressable
        onPress={toTop}
        accessibilityRole="button"
        accessibilityLabel={t("맨 위로")}
        style={({ pressed }) => [styles.btn, { bottom, backgroundColor: p.bg, borderColor: p.line }, press(pressed, "icon")]}
      >
        <Ionicons name="chevron-up" size={14} color={p.text} />
        <Text variant="caption" style={styles.label}>{t("맨 위로")}</Text>
      </Pressable>
    ) : null;
  return { ref, scrollProps: { onScroll, scrollEventThrottle: 64 }, button };
}

const styles = StyleSheet.create({
  btn: { position: "absolute", alignSelf: "center", flexDirection: "row", gap: 7, height: 44, paddingHorizontal: 18, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: fonts.semibold },
});
