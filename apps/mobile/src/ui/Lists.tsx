import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@/ui/Icon";
import { t } from "@sotdam/shared";
import { Text } from "./Text";
import { fonts, press, usePalette } from "./theme";

/*
 * 납작한 묶음 화면 부품(DESIGN.md 14장) — 웹 SectionBand · MenuList · ShortcutRow 와 같은 모양.
 * 카드 대신 화면 폭 끝까지 이어지는 띠로 묶음을 나누고, 줄은 카드 없이 둔다.
 */

/** 섹션 사이 굵은 띠: 화면 폭 끝까지 8, 바깥 바탕색 */
export function SectionBand() {
  return <View accessible={false} style={styles.band} />;
}

export type MenuItem = { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; badge?: number };

/** 묶음 메뉴: 머리글(굵게) + 아이콘·이름 줄(높이 52) */
export const MenuList = memo(function MenuList({ title, items }: { title?: string; items: MenuItem[] }) {
  const p = usePalette();
  return (
    <View style={styles.menu}>
      {title ? (
        <Text variant="h2" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View style={styles.menuGrid}>
      {items.map((it) => (
        <Pressable
          key={it.label}
          onPress={it.onPress}
          accessibilityRole="button"
          accessibilityLabel={it.badge ? t("{label}, {n}개", { label: it.label, n: it.badge }) : it.label}
          style={({ pressed }) => [styles.menuRow, { borderColor: p.line, backgroundColor: pressed ? p.surface : p.bg }, press(pressed, "card", 1)]}
        >
          <Ionicons name={it.icon} size={20} color={p.text} />
          <Text variant="body" numberOfLines={2} style={{ flex: 1, lineHeight: 19, letterSpacing: -0.4 }}>
            {it.label}
          </Text>
          {it.badge ? (
            <View style={[styles.badge, { backgroundColor: p.accent }]}>
              <Text variant="caption" color={p.onAccent} style={{ fontFamily: fonts.bold }}>
                {it.badge > 99 ? "99+" : it.badge}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ))}
      </View>
    </View>
  );
});

/** 바로가기 원 3~4개: 주황 옅은 원(56) 안 아이콘 + 아래 이름 */
export const ShortcutRow = memo(function ShortcutRow({ items }: { items: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }[] }) {
  const p = usePalette();
  return (
    <View style={styles.shortcuts}>
      {items.map((s) => (
        <Pressable key={s.label} onPress={s.onPress} accessibilityRole="button" accessibilityLabel={s.label} style={({ pressed }) => [styles.shortcut, press(pressed, "sm")]}>
          <View style={[styles.circle, { backgroundColor: p.surface }]}>
            <Ionicons name={s.icon} size={20} color={p.text} />
          </View>
          <Text variant="caption" numberOfLines={1}>
            {s.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
});

/** 프로필 줄: 원(64) + 이름 + 옅은 한 줄 (+ 오른쪽 ›) */
export function ProfileRow({ initial, title, sub, onPress, right }: { initial?: string; title: string; sub?: string; onPress?: () => void; right?: ReactNode }) {
  const p = usePalette();
  const body = (
    <>
      <View style={[styles.avatar, { backgroundColor: p.surface2 }]}>
        {initial ? <Text variant="title">{initial}</Text> : <Ionicons name="person" size={30} color={p.muted} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="h2" numberOfLines={1} >
          {title}
        </Text>
        {sub ? (
          <Text variant="caption" color={p.faint} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={22} color={p.muted} /> : null)}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [styles.profile, press(pressed, "card")]}>
      {body}
    </Pressable>
  ) : (
    <View style={styles.profile}>{body}</View>
  );
}

/** 점선 안내 상자(주황 점선 테두리): 왼쪽 굵은 이름 · 오른쪽 안내 한 줄 › */
export function DashedNotice({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${text}`} style={({ pressed }) => [styles.dashed, { borderColor: "#cfcbc2" }, press(pressed, "card")]}>
      <Text variant="bodyBold" color={p.gold} style={{ fontSize: 14 }}>
        {label}
      </Text>
      <View style={styles.dashedRight}>
        <Text variant="caption" color={p.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
          {text}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={p.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  band: { height: 4 },
  menu: { gap: 10 },
  menuGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 11, minHeight: 54, flexGrow: 1, flexBasis: "47%", maxWidth: "49.2%", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 17, borderWidth: 1 },
  badge: { minWidth: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  shortcuts: { flexDirection: "row", paddingVertical: 12 },
  shortcut: { flex: 1, alignItems: "center", gap: 8, minHeight: 48 },
  circle: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  profile: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  dashed: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 48, borderWidth: 1, borderStyle: "dashed", borderRadius: 17, paddingHorizontal: 16, paddingVertical: 12 },
  dashedRight: { flexDirection: "row", alignItems: "center", gap: 2, flexShrink: 1 },
});
