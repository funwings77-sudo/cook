import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { levelLabel, t, type LiveSession } from "@sotdam/shared";
import { dateTimeLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { liveAccessLabel, livePriceText, liveStatusLabel } from "@/lib/v4labels";
import { Cover } from "@/ui/Cover";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { Countdown, StatusPill } from "@/ui/V4";

/** 라이브 카드 한 줄(목록 · 내 라이브). */
export function LiveRow({ l }: { l: LiveSession }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/lives/[id]", params: { id: String(l.id) } })}
      accessibilityRole="button"
      accessibilityLabel={`${l.title}, ${l.creator.displayName}, ${dateTimeLabel(l.startsAt)}, ${livePriceText(l)}${l.rsvpByMe ? `, ${t("신청함")}` : ""}`}
      style={({ pressed }) => [styles.row, glass(p), { opacity: pressed ? 0.85 : 1 }]}
    >
      <Cover uri={l.coverUrl} style={styles.cover} rounded={14} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.pills}>
          {l.status === "LIVE" ? <StatusPill label={t("● 방송 중")} tone="dark" /> : l.status !== "SCHEDULED" ? <StatusPill label={liveStatusLabel[l.status]} /> : null}
          {l.rsvpByMe ? <StatusPill label={t("신청함")} tone="ok" /> : null}
          {l.access !== "LOCKED" && l.priceKrw > 0 ? <StatusPill label={liveAccessLabel[l.access]} /> : null}
        </View>
        <Text variant="bodyBold" numberOfLines={2}>
          {l.title}
        </Text>
        <Text variant="caption" color={p.muted} numberOfLines={1}>
          {l.creator.displayName} · {levelLabel[l.level]} · {minutesLabel(l.minutes)}
        </Text>
        <Text variant="caption" color={p.muted}>
          {dateTimeLabel(l.startsAt)}
        </Text>
        {l.status === "SCHEDULED" ? <Countdown to={l.startsAt} /> : null}
        <Text variant="bodyBold">{livePriceText(l)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 12 },
  cover: { width: 104, height: 104 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
});
