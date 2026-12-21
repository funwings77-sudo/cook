import { memo } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./Text";
import { r5, size, press, usePalette } from "./theme";

/** 분류 칩(v6.1, DESIGN.md 12.2): 선택 = orange 채움 흰 글자, 나머지 = 투명 + line 테두리 muted 글자. */
export const Chip = memo(function Chip({
  label,
  selected,
  onPress,
  emoji,
  icon,
  trailing,
  accessibilityLabel,
  check,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  emoji?: string;
  /** 앞 아이콘(거르기 등) */
  icon?: keyof typeof Ionicons.glyphMap;
  /** 뒤 아이콘(지우기 ✕ 등) */
  trailing?: keyof typeof Ionicons.glyphMap;
  accessibilityLabel?: string;
  check?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={!onPress}
      hitSlop={{ top: 5, bottom: 5 }}
      style={({ pressed }) => [
        styles.chip,
        // v8(DESIGN §17): 고른 칩 = 코랄 주황 채움 + 흰 글자, 나머지 = 테두리 없는 면
        selected ? { backgroundColor: p.accent, borderColor: p.accent, borderWidth: 1 } : { backgroundColor: p.surface2, borderColor: p.surface2, borderWidth: 1 },
        press(pressed, "sm", 0.8),
      ]}
    >
      {icon ? <Ionicons name={icon} size={16} color={selected ? p.onAccent : p.text} /> : null}
      {emoji ? <Text style={styles.emoji}>{emoji}</Text> : null}
      <Text variant="bodyBold" color={selected ? p.onAccent : p.text} style={{ fontSize: 15 }}>
        {label}
      </Text>
      {check && selected ? <Ionicons name="checkmark" size={18} color={p.onAccent} /> : null}
      {trailing ? <Ionicons name={trailing} size={16} color={selected ? p.onAccent : p.muted} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
    // 보이는 높이 38(시안의 낮은 알약) + 위아래 여백 5로 터치 48
    minHeight: size.touchMin - 10,
    borderRadius: r5.pill,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  emoji: { fontSize: 18 },
});
