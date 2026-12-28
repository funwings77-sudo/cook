import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, motion, t } from "@sotdam/shared";
import { useLoginOpen } from "@/lib/session";
import { floatingShadow, radius, space, usePalette } from "./theme";

/**
 * 아래에서 올라오는 시트. 앱에서 쓰는 움직임은 이 전환(280ms)과 완성 축하 두 가지뿐.
 * 움직임 줄이기 설정이면 바로 나타난다.
 */
export function Sheet({ visible, onClose, children, dark }: { visible: boolean; onClose: () => void; children: ReactNode; dark?: boolean }) {
  const p0 = usePalette();
  const p = dark ? { bg: color.cookBg, line: color.cookLine } : { bg: p0.bgTop, line: "rgba(60,40,15,0.24)" };
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const loginOpen = useLoginOpen(); // 로그인 화면을 가리지 않게 잠시 비킨다
  const [mounted, setMounted] = useState(visible);
  const y = useSharedValue(height);

  useEffect(() => {
    const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
    if (visible) {
      setMounted(true);
      y.value = reduce ? 0 : withTiming(0, { duration: motion.sheetMs, easing: ease });
    } else if (mounted) {
      if (reduce) {
        y.value = height;
        setMounted(false);
      } else {
        y.value = withTiming(height, { duration: 220, easing: ease }, (done) => {
          if (done) runOnJS(setMounted)(false);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - y.value / height }));

  return (
    <Modal visible={mounted && !loginOpen} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("닫기")} accessibilityRole="button" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.kav} pointerEvents="box-none">
      <Animated.View
        accessibilityViewIsModal
        style={[styles.sheet, floatingShadow, { backgroundColor: p.bg, borderColor: "rgba(60,40,15,0.14)", borderWidth: 1, borderBottomWidth: 0, paddingBottom: insets.bottom + 16 }, sheetStyle]}
      >
        <View style={[styles.handle, { backgroundColor: p.line }]} />
        {children}
      </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(30,20,8,0.5)" },
  kav: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: space.screenX,
    paddingTop: 10,
    gap: 14,
    maxHeight: "88%",
  },
  handle: { alignSelf: "center", width: 44, height: 5, borderRadius: 3, marginBottom: 4 },
});
