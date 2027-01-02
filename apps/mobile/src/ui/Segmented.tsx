// 두세 가지 중 하나 고르기: 회색 상자 안에서 고른 칸만 흰색
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { usePalette } from "./theme";

export function Segmented<T extends string | number>({ items, value, onChange, label }: { items: readonly { v: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  const p = usePalette();
  return (
    <View style={[s.box, { backgroundColor: p.surface }]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {items.map((o) => {
        const on = o.v === value;
        return (
          <Pressable key={String(o.v)} onPress={() => onChange(o.v)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[s.cell, on && s.on]}>
            <Text variant={on ? "bodyBold" : "body"} style={{ fontSize: 15, lineHeight: 20 }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: "row", borderRadius: 16, padding: 4 },
  cell: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  on: { backgroundColor: "#ffffff", boxShadow: "0 1px 4px rgba(27,26,24,0.1)" },
});
