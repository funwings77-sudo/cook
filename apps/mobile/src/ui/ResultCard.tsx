import { memo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./Text";
import { radius, usePalette } from "./theme";

/** 결과는 카드로: 제목 · 한 줄 요약 · 행동 버튼. 면 대신 1px 실선. */
export const ResultCard = memo(function ResultCard({
  icon,
  title,
  summary,
  children,
  actions,
  tone = "plain",
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  summary?: string;
  children?: ReactNode;
  actions?: ReactNode;
  tone?: "plain" | "muted";
}) {
  const p = usePalette();
  return (
    <View style={[styles.card, { borderColor: p.line, backgroundColor: tone === "muted" ? p.surface : "transparent" }]}>
      <View style={styles.head}>
        {icon ? <Ionicons name={icon} size={22} color={p.text} /> : null}
        <Text variant="h2" style={{ flex: 1 }}>
          {title}
        </Text>
      </View>
      {summary ? (
        <Text variant="body" color={p.muted}>
          {summary}
        </Text>
      ) : null}
      {children}
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 2 },
});
