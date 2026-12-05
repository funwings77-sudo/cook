import { memo } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./Text";
import { radius, size, usePalette } from "./theme";

/** 선택 칩: 선택되면 잉크 면(사프란은 화면당 1곳이라 칩에는 쓰지 않는다). */
export const Chip = memo(function Chip({
  label,
  selected,
  onPress,
  emoji,
  check,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  emoji?: string;
  check?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.chip,
        selected ? { backgroundColor: p.primaryBg, borderColor: p.primaryBg } : { backgroundColor: "transparent", borderColor: p.line },
        { opacity: pressed ? 0.75 : 1 },
      ]}
    >
      {emoji ? <Text style={styles.emoji}>{emoji}</Text> : null}
      <Text variant="bodyBold" color={selected ? p.primaryText : p.text}>
        {label}
      </Text>
      {check && selected ? <Ionicons name="checkmark" size={18} color={p.primaryText} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
    minHeight: size.touchMin,
    borderRadius: radius.chip,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
  },
  emoji: { fontSize: 18 },
});
