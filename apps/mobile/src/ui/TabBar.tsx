import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { haptic } from "@/lib/haptics";
import { useUnread } from "@/lib/inbox";
import { Text } from "./Text";
import { color, floatingShadow, size } from "./theme";

export const TABS: { name: string; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap }[] = [
  { name: "index", label: "홈", icon: "home-outline", iconOn: "home" },
  { name: "search", label: "찾기", icon: "search-outline", iconOn: "search" },
  { name: "kitchen", label: "내 주방", icon: "restaurant-outline", iconOn: "restaurant" },
  { name: "me", label: "나", icon: "person-outline", iconOn: "person" },
];

/** 떠 있는 잉크색 알약 탭 막대. 아이콘+글자 항상 함께, 선택 탭만 사프란. */
export const FloatingTabBar = memo(function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnread();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={[styles.bar, floatingShadow]} accessibilityRole="tablist">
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
          const fg = focused ? color.saffron : "#c9cbc6";
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.name === "me" && unread ? `${tab.label}, 새 알림 ${unread}개` : tab.label}
              style={styles.item}
            >
              <View>
                <Ionicons name={focused ? tab.iconOn : tab.icon} size={22} color={fg} />
                {tab.name === "me" && unread ? <View style={styles.badge} /> : null}
              </View>
              <Text variant="caption" color={fg} style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {tab.label}
              </Text>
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
    backgroundColor: color.ink,
    borderRadius: 34,
    paddingHorizontal: 8,
    paddingVertical: 6,
    width: "100%",
    maxWidth: 480,
  },
  item: { flex: 1, minHeight: size.touchMin + 8, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { fontSize: 12, lineHeight: 16 },
  badge: { position: "absolute", top: -2, right: -4, width: 9, height: 9, borderRadius: 5, backgroundColor: "#f4f1e8", borderWidth: 1.5, borderColor: color.ink },
});
