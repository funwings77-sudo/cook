import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Animated, type StyleProp, type ViewStyle } from "react-native";

/** 조용한 등장: 200ms 페이드 + 8px 위로. 움직임 줄이기면 바로 보인다. */
export function FadeIn({ children, style, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      if (reduce) v.setValue(1);
      else Animated.timing(v, { toValue: 1, duration: 200, delay, useNativeDriver: true }).start();
    });
    return () => {
      alive = false;
    };
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>{children}</Animated.View>
  );
}
