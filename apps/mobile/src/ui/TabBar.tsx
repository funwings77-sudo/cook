import { memo } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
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
 * 탭 막대에 보이는 5칸(웹과 같다): 홈 · 찾기 · 냉장고털기(가운데 주황 원) · 가져오기 · 나.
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
/** 막대 위로 살짝 솟은 코랄 주황 원 칸 */
const CENTER = "fridge";

/**
 * 떠 있는 탭(v8, DESIGN.md 17.3): 숯색 알약 막대(높이 68) 안 5칸.
 * 가운데(냉장고털기)는 막대 위로 솟은 주황 원 — 아이콘과 글자가 원 안에 흰색. 나머지: 고르면 흰색 + 굵게, 아니면 옅은 회색.
 */
export const FloatingTabBar = memo(function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnread();
  const p = usePalette();
  const router = useRouter();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 12 }]}>
      <View style={[styles.bar, floatingShadow, { backgroundColor: p.surface, borderColor: p.line }]} accessibilityRole="tablist">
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
          if (tab.name === CENTER) {
            return (
              <Pressable key={tab.name} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label}
                style={({ pressed }) => [styles.item, press(pressed, "icon", 0.8)]}>
                <View style={[styles.center, { backgroundColor: p.accent, borderColor: p.bg }, centerShadow]}>
                  <Ionicons name={tab.iconOn} size={22} color="#fff" />
                  <Text variant="caption" color="#fff" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit style={styles.centerLabel}>{t(tab.label)}</Text>
                </View>
              </Pressable>
            );
          }
          const fg = focused ? p.text : p.muted;
          return (
            <Pressable
              key={tab.name}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              style={({ pressed }) => [styles.item, press(pressed, "sm", 0.7)]}
            >
              <View>
                <Ionicons name={focused ? tab.iconOn : tab.icon} size={23} color={fg} />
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

const centerShadow =
  Platform.OS === "ios"
    ? { shadowColor: "#ff6a3d", shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }
    : { elevation: 10 };

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 18, right: 18, alignItems: "center" },
  bar: {
    width: "100%",
    maxWidth: 404,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    height: 68,
    paddingHorizontal: 6,
    borderRadius: r5.pill,
    borderWidth: 1,
  },
  item: { flex: 1, height: 60, minWidth: size.touchMin, paddingHorizontal: 2, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontSize: 11, lineHeight: 15 },
  center: { marginTop: -22, width: 66, height: 66, borderRadius: 33, borderWidth: 4, alignItems: "center", justifyContent: "center", gap: 1 },
  centerLabel: { fontSize: 10, lineHeight: 13, fontFamily: fonts.bold, paddingHorizontal: 4 },
  badge: { position: "absolute", top: -2, right: -5, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
