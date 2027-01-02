import { memo } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Glyph, Ionicons } from "@/ui/Icon";
import { Text } from "./Text";
import { r5, press, usePalette } from "./theme";

/** 분류 칩(v9, DESIGN.md 18): 선택 = 호박 노랑 채움 + 짙은 갈색 글자, 나머지 = 먹색 면 + 옅은 테두리. */
export const Chip = memo(function Chip({
  label,
  selected,
  onPress,
  emoji,
  icon,
  trailing,
  accessibilityLabel,
  check,
  soft = check,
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
  /** 거르기 · 여러 개 고르기: 흰 바탕, 고르면 옅은 노랑 */
  soft?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={!onPress}
      hitSlop={{ top: 3, bottom: 3 }}
      style={({ pressed }) => [
        styles.chip,
        // v9(DESIGN §18): 고른 칩 = 호박 노랑 채움 + 짙은 갈색 글자, 나머지 = 먹색 면 + 옅은 테두리
        { borderWidth: 1, borderColor: selected ? p.accent : p.line, backgroundColor: soft ? (selected ? p.accentSoft : p.bg) : selected ? p.accent : p.surface2 },
        press(pressed, "sm", 0.8),
      ]}
    >
      {icon ? <Ionicons name={icon} size={16} color={selected ? p.onAccent : p.text} /> : null}
      {emoji ? <Glyph e={emoji} size={17} /> : null}
      <Text variant={selected && !soft ? "bodyBold" : "body"} color={p.text} style={{ fontSize: 15, lineHeight: 20 }}>
        {label}
      </Text>
      {check && selected ? <Ionicons name="checkmark" size={14} color={p.onAccent} /> : null}
      {trailing ? <Ionicons name={trailing} size={16} color={selected ? p.onAccent : p.muted} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
    // 보이는 높이 42 + 위아래 여백 3으로 터치 48
    minHeight: 42,
    borderRadius: r5.pill,
    paddingHorizontal: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
});
