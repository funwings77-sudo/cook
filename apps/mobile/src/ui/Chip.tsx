import { memo } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./Text";
import { glass, r5, size, usePalette } from "./theme";

/** 선택 칩(v5): 알약. 선택 = 잉크 바탕 흰 글자, 나머지 = 유리. */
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
        selected ? { backgroundColor: p.primaryBg, borderColor: p.primaryBg, borderWidth: 1 } : glass(p),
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
    borderRadius: r5.pill,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  emoji: { fontSize: 18 },
});
