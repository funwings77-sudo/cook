import { StyleSheet, View } from "react-native";
import { intlLocale, t, type PlayTray } from "@sotdam/shared";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

const on = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString(intlLocale(), { ...o, timeZone: "UTC" });
export const weekRange = (w: PlayTray) => `${on(w.from, { month: "short", day: "numeric" })} ~ ${on(w.to, { month: "short", day: "numeric" })}`;

/** 이번 주 상차림: 놀이한 날 그릇 하나, 나온 요리를 그날 만들었으면 음식이 담긴 그릇. 쉬어도 사라지지 않는다 */
export function Tray({ tray, title }: { tray: PlayTray; title?: string }) {
  const p = usePalette();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}><Text variant="bodyBold">{title ?? t("이번 주 상차림")}</Text><Text variant="caption" color={p.muted}>{t("그릇 {n}개", { n: tray.count })}</Text></View>
      <View style={styles.tray}>
        {tray.days.map((d) => {
          const day = on(d.date, { weekday: "short" });
          return (
            <View key={d.date} style={styles.day} accessible accessibilityLabel={`${day}: ${d.filled ? t("만들어 먹은 날") : d.played ? t("놀이한 날") : t("빈자리")}`}>
              <View style={styles.seat}>{d.played || d.filled ? <Bowl full={d.filled} /> : <View style={styles.empty} />}</View>
              <Text color="#fff" style={{ fontSize: 14, lineHeight: 18 }} maxFontSizeMultiplier={1.3}>{day}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
const Bowl = ({ full }: { full: boolean }) => (
  <View style={{ width: 36, alignItems: "center" }}>
    {full ? <Text style={{ fontSize: 14, lineHeight: 16, marginBottom: -3 }} maxFontSizeMultiplier={1}>🍚</Text> : null}
    <View style={[styles.rim, { backgroundColor: full ? "#e8633a" : "#eee7da" }]} /><View style={styles.body}><View style={styles.line} /></View>
  </View>
);
const styles = StyleSheet.create({
  tray: { flexDirection: "row", gap: 4, backgroundColor: "#8a5a2b", borderRadius: 18, borderBottomWidth: 6, borderBottomColor: "#6d4319", padding: 8 },
  day: { flex: 1, alignItems: "center", gap: 4 },
  seat: { height: 44, alignItems: "center", justifyContent: "center" },
  empty: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderStyle: "dashed", borderColor: "#d9b483" },
  rim: { width: 36, height: 8, borderRadius: 4, borderWidth: 1, borderColor: "#fff", zIndex: 1 },
  body: { width: 34, height: 17, marginTop: -3, backgroundColor: "#fff", borderBottomLeftRadius: 17, borderBottomRightRadius: 17, justifyContent: "center" },
  line: { height: 2, backgroundColor: "#bcd3e6", marginHorizontal: 3 },
});
