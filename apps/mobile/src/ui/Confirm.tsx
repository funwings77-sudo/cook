import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PrimaryButton, TextButton } from "./Button";
import { Sheet } from "./Sheet";
import { Text } from "./Text";
import { radius, usePalette } from "./theme";

export type ConfirmProps = {
  title: string;
  /** 무엇이 일어나는지 — 짧은 줄 2~4개 */
  points: string[];
  amount?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  note?: string | null;
};

/** 되돌릴 수 없는 일 전의 확인 카드: 설명 + 확인 버튼 1개 + 취소. */
export function ConfirmCard({ title, points, amount, confirmLabel, onConfirm, onCancel, busy, note }: ConfirmProps) {
  const p = usePalette();
  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.card, { borderColor: p.line }]}>
        <Text variant="h2">{title}</Text>
        {amount ? <Text variant="title">{amount}</Text> : null}
        {points.map((t) => (
          <View key={t} style={styles.point}>
            <Ionicons name="information-circle-outline" size={18} color={p.muted} style={{ marginTop: 3 }} />
            <Text variant="body" color={p.muted} style={{ flex: 1 }}>
              {t}
            </Text>
          </View>
        ))}
      </View>
      {note ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {note}
        </Text>
      ) : null}
      <PrimaryButton label={confirmLabel} onPress={onConfirm} loading={busy} />
      <View style={{ alignItems: "center" }}>
        <TextButton label="취소" onPress={onCancel} />
      </View>
    </View>
  );
}

export function ConfirmSheet({ visible, ...props }: ConfirmProps & { visible: boolean }) {
  return (
    <Sheet visible={visible} onClose={props.onCancel}>
      <ConfirmCard {...props} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 8 },
  point: { flexDirection: "row", gap: 8 },
});
