import { StyleSheet, View } from "react-native";
import { intlLocale, t, type PlayTray } from "@sotdam/shared";
import { Ic } from "@/ui/Icon";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

const on = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString(intlLocale(), { ...o, timeZone: "UTC" });
export const weekRange = (w: PlayTray) => `${on(w.from, { month: "short", day: "numeric" })} ~ ${on(w.to, { month: "short", day: "numeric" })}`;

/** 이번 주 상차림: 놀이한 날 그릇 하나, 나온 요리를 그날 만들었으면 음식이 담긴 그릇. 쉬어도 사라지지 않는다 */
export function Tray({ tray, title }: { tray: PlayTray; title?: string }) {
  const p = usePalette();
  return (
    <View style={[styles.box, { backgroundColor: p.surface }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Text variant="bodyBold" style={{ fontSize: 15 }}>{title ?? t("이번 주 상차림")}</Text><Text variant="body" color={p.muted}>{t("그릇 {n}개", { n: tray.count })}</Text></View>
      <View style={{ flexDirection: "row" }}>
        {tray.days.map((d) => {
          const day = on(d.date, { weekday: "short" });
          return (
            <View key={d.date} style={styles.day} accessible accessibilityLabel={`${day}: ${d.filled ? t("만들어 먹은 날") : d.played ? t("놀이한 날") : t("빈자리")}`}>
              <View style={[styles.seat, d.filled ? { backgroundColor: p.accent } : d.played ? { backgroundColor: p.bg } : styles.empty]}>{d.filled || d.played ? <Ic name={d.filled ? "bowl" : "rice"} size={18} /> : null}</View>
              <Text variant="caption" color={p.muted} style={{ fontSize: 13, lineHeight: 18 }} maxFontSizeMultiplier={1.3}>{day}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  box: { borderRadius: 22, paddingHorizontal: 18, paddingVertical: 17, gap: 13 },
  day: { flex: 1, alignItems: "center", gap: 6 },
  seat: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  empty: { borderWidth: 1.5, borderStyle: "dashed", borderColor: "#c9c5bc" },
});
