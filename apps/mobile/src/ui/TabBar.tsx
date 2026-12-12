import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { t, tk } from "@sotdam/shared";
import { haptic } from "@/lib/haptics";
import { useUnread } from "@/lib/inbox";
import { Text } from "./Text";
import { floatingShadow, fonts, r5, size, press, usePalette } from "./theme";

/** 탭 막대에 보이는 5칸. '내 주방'(kitchen)은 탭 경로로 남겨 두되 막대에는 없다(나·홈에서 연다). */
export const TABS: { name: string; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap }[] = [
  { name: "index", label: tk("홈"), icon: "home-outline", iconOn: "home" },
  { name: "search", label: tk("찾기"), icon: "search-outline", iconOn: "search" },
  { name: "fridge", label: tk("냉장고털기"), icon: "snow-outline", iconOn: "snow" },
  { name: "plan", label: tk("식단"), icon: "calendar-outline", iconOn: "calendar" },
  { name: "me", label: tk("나"), icon: "person-outline", iconOn: "person" },
];

/**
 * 떠 있는 탭(v6.1, DESIGN.md 12.2): surface 알약 막대(높이 64) 안 5칸 아이콘 + 글자(홈·찾기·냉장고털기·식단·나).
 * 선택 = orange 아이콘 + 글자. 떨어진 ✦ 버튼 없음 — AI는 홈 머리·검색·상세에서 연다.
 */
export const FloatingTabBar = memo(function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnread();
  const p = usePalette();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 12 }]}>
      <View style={[styles.bar, floatingShadow, { backgroundColor: p.surface, borderColor: p.line }]} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS.find((x) => x.name === route.name);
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
          const fg = focused ? p.accent : p.muted;
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge ? t("{label}, 새 알림 {n}개", { label: t(tab.label), n: unread }) : t(tab.label)}
              style={({ pressed }) => [styles.item, press(pressed, "sm", 0.7)]}
            >
              <View>
                <Ionicons name={focused ? tab.iconOn : tab.icon} size={22} color={fg} />
                {badge ? <View style={[styles.badge, { backgroundColor: p.accent, borderColor: p.surface }]} /> : null}
              </View>
              <Text variant="caption" color={fg} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={[styles.label, focused && { fontFamily: fonts.bold }]}>
                {t(tab.label)}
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
    width: "100%",
    maxWidth: 404,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    height: 64,
    paddingHorizontal: 6,
    borderRadius: r5.pill,
    borderWidth: 1,
  },
  item: { flex: 1, height: 60, minWidth: size.touchMin, paddingHorizontal: 2, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { fontSize: 11, lineHeight: 15 },
  badge: { position: "absolute", top: -2, right: -5, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
