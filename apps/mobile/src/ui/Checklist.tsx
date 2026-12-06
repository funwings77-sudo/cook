import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { color, t } from "@sotdam/shared";
import { Text } from "./Text";
import { usePalette } from "./theme";

export type CheckState = "done" | "current" | "upcoming";
export type CheckItem = { key: string; title: string; sub?: string; state: CheckState; right?: ReactNode };

/**
 * 진행은 세로 체크리스트로: 끝난 단계 olive 체크, 지금 단계 saffron 점, 남은 단계 회색.
 * dark=요리 모드 서랍.
 */
export const Checklist = memo(function Checklist({ items, dark, onPress }: { items: CheckItem[]; dark?: boolean; onPress?: (index: number) => void }) {
  const p = usePalette();
  const text = dark ? color.cookText : p.text;
  const muted = dark ? color.cookMuted : p.muted;
  const line = dark ? color.cookLine : p.dark ? p.line : "rgba(17,20,19,0.18)";
  const okColor = dark ? color.ok : p.dark ? color.ok : color.olive;
  return (
    <View accessibilityRole="list">
      {items.map((it, i) => {
        const last = i === items.length - 1;
        const label = `${it.title}${it.state === "done" ? t(", 끝남") : it.state === "current" ? t(", 지금") : ""}`;
        const body = (
          <View style={styles.row}>
            <View style={styles.rail}>
              {it.state === "done" ? (
                <Ionicons name="checkmark-circle" size={22} color={okColor} />
              ) : it.state === "current" ? (
                <View style={[styles.ring, { borderColor: color.saffron }]}>
                  <View style={styles.dot} />
                </View>
              ) : (
                <View style={[styles.ring, { borderColor: line }]} />
              )}
              {!last ? <View style={[styles.line, { backgroundColor: it.state === "done" ? okColor : line }]} /> : null}
            </View>
            <View style={[styles.content, last && { paddingBottom: 0 }]}>
              <Text variant={it.state === "current" ? "bodyBold" : "body"} color={it.state === "upcoming" ? muted : text}>
                {it.title}
              </Text>
              {it.sub ? (
                <Text variant="caption" color={muted}>
                  {it.sub}
                </Text>
              ) : null}
            </View>
            {it.right}
          </View>
        );
        return onPress ? (
          <Pressable key={it.key} onPress={() => onPress(i)} accessibilityRole="button" accessibilityLabel={label} style={{ minHeight: 48 }}>
            {body}
          </Pressable>
        ) : (
          <View key={it.key} accessibilityLabel={label}>
            {body}
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  rail: { width: 22, alignItems: "center" },
  ring: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.saffron },
  line: { width: 2, flex: 1, minHeight: 14, marginVertical: 3, borderRadius: 1 },
  content: { flex: 1, paddingBottom: 18, gap: 2 },
});
