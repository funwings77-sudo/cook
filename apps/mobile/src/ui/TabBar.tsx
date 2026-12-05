import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { haptic } from "@/lib/haptics";
import { useUnread } from "@/lib/inbox";
import { Text } from "./Text";
import { color, floatingShadow, r5, sky, size, usePalette } from "./theme";

export const TABS: { name: string; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap }[] = [
  { name: "index", label: "홈", icon: "home-outline", iconOn: "home" },
  { name: "search", label: "찾기", icon: "search-outline", iconOn: "search" },
  { name: "kitchen", label: "내 주방", icon: "restaurant-outline", iconOn: "restaurant" },
  { name: "me", label: "나", icon: "person-outline", iconOn: "person" },
];

/**
 * 떠 있는 탭(v5): 잉크 알약 막대(높이 64, 안쪽 여백 6) + 흰 원형 아이콘(48).
 * 선택 탭만 세이지 알약으로 늘어나 "흰 원 아이콘 + 글자"를 보인다. 안전 영역 위 16px에 뜬다.
 */
export const FloatingTabBar = memo(function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnread();
  const p = usePalette();
  // 막대 바탕은 밝은 테마에서 잉크, 어두운 테마에서도 배경보다 한 단계 짙은 잉크(흰 원이 또렷하게)
  const barBg = p.dark ? "#050708" : color.ink;
  const sage = sky.light.sage; // 흰 글자 대비 5:1 — 어두운 테마에서도 같은 세이지를 쓴다
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 16 }]}>
      <View style={[styles.bar, floatingShadow, { backgroundColor: barBg }]} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS.find((t) => t.name === route.name);
          if (!tab) return null;
          const focused = state.index === i;
          const onPress = () => {
            const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) {
              haptic.tap();
              navigateToTab(route.key);
            }
          };
          const badge = tab.name === "me" && !!unread;
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge ? `${tab.label}, 새 알림 ${unread}개` : tab.label}
              style={({ pressed }) => [styles.item, focused && [styles.itemOn, { backgroundColor: sage }], { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={styles.circle}>
                <Ionicons name={focused ? tab.iconOn : tab.icon} size={22} color={color.ink} />
                {badge ? <View style={[styles.badge, { backgroundColor: sage }]} /> : null}
              </View>
              {focused ? (
                <Text variant="bodyBold" color="#ffffff" style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {tab.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 18, right: 18, alignItems: "center" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    height: 64,
    padding: 6,
    gap: 6,
    borderRadius: r5.pill,
    maxWidth: 440,
  },
  item: { height: size.touchMin + 4, minWidth: size.touchMin + 4, borderRadius: r5.pill, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  itemOn: { paddingLeft: 2, paddingRight: 18, gap: 10, justifyContent: "flex-start" },
  circle: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  label: { fontSize: 15, lineHeight: 20 },
  badge: { position: "absolute", top: 8, right: 9, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: "#ffffff" },
});
