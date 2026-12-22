import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useRouter } from "expo-router";
import { t, tk } from "@sotdam/shared";
import { haptic } from "@/lib/haptics";
import { useUnread } from "@/lib/inbox";
import { Text } from "./Text";
import { floatingShadow, fonts, r5, size, press, usePalette } from "./theme";

/**
 * 탭 막대에 보이는 5칸(웹과 같다): 홈 · 찾기 · 냉장고털기 · 가져오기 · 나.
 * '가져오기'는 탭 화면이 아니라 /my-recipes/import 모달을 연다(href). 식단·내 주방은 탭 경로로 남기되 막대에는 없다(나·홈에서 연다).
 */
type TabDef = { name: string; label: string; icon: keyof typeof Ionicons.glyphMap; iconOn: keyof typeof Ionicons.glyphMap; href?: "/my-recipes/import" };
export const TABS: TabDef[] = [
  { name: "index", label: tk("홈"), icon: "home-outline", iconOn: "home" },
  { name: "search", label: tk("찾기"), icon: "search-outline", iconOn: "search" },
  { name: "fridge", label: tk("냉장고털기"), icon: "snow-outline", iconOn: "snow" },
  { name: "import", label: tk("가져오기"), icon: "download-outline", iconOn: "download", href: "/my-recipes/import" },
  { name: "me", label: tk("나"), icon: "person-outline", iconOn: "person" },
];
/**
 * 떠 있는 탭(v9, DESIGN.md 18.3): 먹색 알약 막대(높이 64, 옅은 테두리) 안 5칸.
 * 고른 칸은 호박 노랑 알약으로 채우고 짙은 갈색 아이콘 + 굵은 글자, 나머지는 옅은 크림색.
 */
export const FloatingTabBar = memo(function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnread();
  const p = usePalette();
  const router = useRouter();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 12 }]}>
      <View style={[styles.bar, floatingShadow, { backgroundColor: "#3a3429", borderColor: "rgba(236,225,209,0.18)" }]} accessibilityRole="tablist">
        {TABS.map((tab) => {
          const i = state.routes.findIndex((r) => r.name === tab.name);
          const route = i >= 0 ? state.routes[i] : null;
          if (!route && !tab.href) return null;
          const focused = !!route && state.index === i;
          const onPress = () => {
            if (tab.href) { haptic.tap(); router.push(tab.href); return; }
            const e = emitter.emit({ type: "tabPress", target: route!.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) {
              haptic.tap();
              navigateToTab(route!.key);
            }
          };
          const badge = tab.name === "me" && !!unread;
          const label = badge ? t("{label}, 새 알림 {n}개", { label: t(tab.label), n: unread }) : t(tab.label);
          const fg = focused ? p.onAccent : p.muted;
          return (
            <Pressable
              key={tab.name}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              style={({ pressed }) => [styles.item, focused && { backgroundColor: p.accent }, press(pressed, "sm", 0.7)]}
            >
              <View>
                <Ionicons name={focused ? tab.iconOn : tab.icon} size={23} color={fg} />
                {badge ? <View style={[styles.badge, focused ? { backgroundColor: p.onAccent, borderColor: p.accent } : { backgroundColor: p.accent, borderColor: "#3a3429" }]} /> : null}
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
    gap: 2,
    borderRadius: r5.pill,
    borderWidth: 1,
  },
  item: { flex: 1, height: 52, minWidth: size.touchMin, paddingHorizontal: 2, borderRadius: r5.pill, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontSize: 11, lineHeight: 15 },
  badge: { position: "absolute", top: -2, right: -5, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
