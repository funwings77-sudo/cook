import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ic } from "@/ui/Icon";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useRouter } from "expo-router";
import { t, tk, type IconKey } from "@sotdam/shared";
import { haptic } from "@/lib/haptics";
import { useUnread } from "@/lib/inbox";
import { Text } from "./Text";
import { fonts, size, press, usePalette } from "./theme";

/**
 * 탭 막대에 보이는 5칸(웹과 같다): 홈 · 찾기 · 냉장고털기 · 가져오기 · 나.
 * '가져오기'는 탭 화면이 아니라 /my-recipes/import 모달을 연다(href). 식단·내 주방은 탭 경로로 남기되 막대에는 없다(나·홈에서 연다).
 */
type TabDef = { name: string; label: string; icon: IconKey; iconOn: IconKey; href?: "/my-recipes/import" };
export const TABS: TabDef[] = [
  { name: "index", label: tk("홈"), icon: "home", iconOn: "homeFill" },
  { name: "search", label: tk("찾기"), icon: "search", iconOn: "searchFill" },
  { name: "fridge", label: tk("냉장고"), icon: "fridge", iconOn: "fridgeFill" },
  { name: "import", label: tk("가져오기"), icon: "download", iconOn: "downloadBold", href: "/my-recipes/import" },
  { name: "me", label: tk("나"), icon: "user", iconOn: "userFill" },
];
/**
 * 탭 막대(DESIGN §28, 웹 Nav 와 같다): 화면 아래에 붙은 흰 막대(높이 76, 위에 가는 선) 안 5칸.
 * 고른 칸은 46×34 노랑 칸 안의 채운 아이콘 + 굵은 글자, 나머지는 선 아이콘 + 회색 글자.
 */
export const FloatingTabBar = memo(function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnread();
  const p = usePalette();
  const router = useRouter();
  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom, backgroundColor: p.bg, borderTopColor: p.line }]}>
      <View style={styles.bar} accessibilityRole="tablist">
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
              <View key={focused ? "on" : "off"} style={[styles.icon, { backgroundColor: focused ? p.accent : p.bg }]}>
                <Ic name={focused ? tab.iconOn : tab.icon} size={21} color={focused ? p.onAccent : "#151412"} />
                {badge ? <View style={[styles.badge, focused ? { backgroundColor: p.onAccent, borderColor: p.accent } : { backgroundColor: p.accent, borderColor: p.bg }]} /> : null}
              </View>
              <Text variant="caption" color={fg} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={[styles.label, focused && { fontFamily: fonts.semibold }]}>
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
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: 1 },
  bar: { width: "100%", maxWidth: 440, alignSelf: "center", flexDirection: "row", alignItems: "center", height: 76, paddingHorizontal: 10 },
  item: { flex: 1, height: 64, minWidth: size.touchMin, alignItems: "center", justifyContent: "center", gap: 4 },
  icon: { width: 46, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, lineHeight: 15, letterSpacing: -0.3 },
  badge: { position: "absolute", top: 2, right: 6, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
