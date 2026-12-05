import { memo, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./Text";
import { color, radius, size, usePalette } from "./theme";

type PrimaryProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  large?: boolean;
  /** 화면의 사프란 포인트를 이 버튼 화살표가 가져간다(화면당 1곳). false면 화살표를 흰 원으로. */
  accent?: boolean;
  style?: StyleProp<ViewStyle>;
  tone?: "ink" | "light";
};

/** 주요 버튼: 56~64 높이 알약형 + 오른쪽 사프란 원형 화살표. */
export const PrimaryButton = memo(function PrimaryButton({ label, onPress, disabled, loading, large, accent = true, style, tone = "ink" }: PrimaryProps) {
  const p = usePalette();
  const bg = tone === "light" ? color.cookText : p.primaryBg;
  const fg = tone === "light" ? color.ink : p.primaryText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        { backgroundColor: bg, height: large ? size.buttonHLg : size.buttonH, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      <Text variant="button" color={fg} numberOfLines={1} style={styles.primaryLabel}>
        {label}
      </Text>
      <View style={[styles.arrow, { backgroundColor: accent ? color.saffron : fg === "#ffffff" ? "#ffffff22" : "#00000014" }]}>
        {loading ? <ActivityIndicator color={color.ink} /> : <Ionicons name="arrow-forward" size={22} color={accent ? color.ink : fg} />}
      </View>
    </Pressable>
  );
});

type SecondaryProps = { label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; disabled?: boolean; style?: StyleProp<ViewStyle>; fg?: string };

/** 보조 버튼: 돌 색 면, 48 이상. */
export const SecondaryButton = memo(function SecondaryButton({ label, onPress, icon, disabled, style, fg }: SecondaryProps) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.secondary, { borderColor: p.line, backgroundColor: pressed ? p.surface : "transparent", opacity: disabled ? 0.45 : 1 }, style]}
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

/** 아이콘 원형 버튼(48×48). */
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
      style={({ pressed }) => [styles.icon, bg ? { backgroundColor: bg } : { borderWidth: 1, borderColor: p.line }, { opacity: pressed ? 0.7 : 1 }]}
    >
      {children ?? (icon ? <Ionicons name={icon} size={22} color={fg ?? p.text} /> : null)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: { borderRadius: radius.button, flexDirection: "row", alignItems: "center", paddingLeft: 24, paddingRight: 6 },
  primaryLabel: { flex: 1 },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  secondary: {
    minHeight: size.touchMin,
    borderRadius: radius.button,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
  },
  textBtn: { minHeight: size.touchMin, justifyContent: "center", paddingHorizontal: 8 },
  icon: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2, alignItems: "center", justifyContent: "center" },
});
