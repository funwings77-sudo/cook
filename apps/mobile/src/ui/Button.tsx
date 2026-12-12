import { memo, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./Text";
import { color, glass, r5, size, press, usePalette } from "./theme";

type PrimaryProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  large?: boolean;
  /** (v6 호환용, v6.1에서는 쓰지 않음) */
  accent?: boolean;
  style?: StyleProp<ViewStyle>;
  /** ink=v6 saffron 알약(기본), light=요리 모드의 밝은 알약 */
  tone?: "ink" | "light";
};

/** 주요 버튼(v6.1, DESIGN.md 12.2): 높이 56~64, 모서리 16, orange 채움 + 흰 굵은 글자(가운데) + 화살표. 화면당 1~2곳. */
export const PrimaryButton = memo(function PrimaryButton({ label, onPress, disabled, loading, large, style, tone = "ink" }: PrimaryProps) {
  const p = usePalette();
  const light = tone === "light";
  const bg = light ? color.cookText : p.accent;
  const fg = light ? color.ink : p.onAccent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        { backgroundColor: bg, height: large ? size.buttonHLg : size.buttonH, opacity: disabled ? 0.45 : 1 },
        !disabled && press(pressed, "md"),
        style,
      ]}
    >
      <Text variant="button" color={fg} numberOfLines={1} style={styles.primaryLabel}>
        {label}
      </Text>
      {loading ? <ActivityIndicator color={fg} /> : <Ionicons name="arrow-forward" size={20} color={fg} />}
    </Pressable>
  );
});

type SecondaryProps = { label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; disabled?: boolean; style?: StyleProp<ViewStyle>; fg?: string };

/** 보조 버튼: surface 알약 + hairline, 48 이상. */
export const SecondaryButton = memo(function SecondaryButton({ label, onPress, icon, disabled, style, fg }: SecondaryProps) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondary,
        // fg를 직접 주는 곳은 요리 모드: 옅은 밝은 면
        fg ? { backgroundColor: pressed ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" } : glass(p, pressed),
        { opacity: disabled ? 0.45 : 1 },
        !disabled && press(pressed, "md"),
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={20} color={fg ?? p.text} /> : null}
      <Text variant="bodyBold" color={fg ?? p.text}>
        {label}
      </Text>
    </Pressable>
  );
});

/** 글자만 있는 버튼(터치 영역 48). */
export function TextButton({ label, onPress, color: c }: { label: string; onPress: () => void; color?: string }) {
  const p = usePalette();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={styles.textBtn}>
      <Text variant="bodyBold" color={c ?? p.muted} style={{ textDecorationLine: "underline" }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 아이콘 원형 버튼(48×48). bg를 주지 않으면 surface 원. */
export function IconButton({
  icon,
  label,
  onPress,
  bg,
  fg,
  children,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  bg?: string;
  fg?: string;
  children?: ReactNode;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, bg ? { backgroundColor: bg } : glass(p), press(pressed, "icon")]}
    >
      {children ?? (icon ? <Ionicons name={icon} size={22} color={fg ?? p.text} /> : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: { borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 20 },
  primaryLabel: { flexShrink: 1, textAlign: "center" },
  secondary: {
    minHeight: size.touchMin,
    borderRadius: r5.pill,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  textBtn: { minHeight: size.touchMin, justifyContent: "center", paddingHorizontal: 8 },
  icon: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2, alignItems: "center", justifyContent: "center" },
});
