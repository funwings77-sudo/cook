import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t } from "@sotdam/shared";
import { gt } from "@sotdam/shared/games";
import { Tray, weekRange } from "@/features/play/Tray";
import { api } from "@/lib/api";
import { guestKey } from "@/lib/play";
import { useGameLocale } from "@/lib/playRoom";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

/** 지난 상차림 · 요리 도감(놀이에서 만난 요리, 실제로 만들었으면 숟가락 표시) */
export default function PlayRecord() {
  const p = usePalette(), user = useUser(), l = useGameLocale();
  const q = useAsync(async () => api.play.record(await guestKey()), [user?.id]), d = q.data;
  return (
    <Screen back title={t("내 놀이 기록")} headline={{ strong: t("내가 차린 상") }}>
      {!d ? q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : <Skeleton height={420} radius={24} /> : (
        <>
          {d.weeks.map((w, i) => <Tray key={w.from} tray={w} title={i ? weekRange(w) : t("이번 주 상차림")} />)}
          <Text variant="caption" color={p.muted}>{t("놀이에서 만난 요리를 그날 만들고 기록하면 그릇에 음식이 담겨요.")}{user ? "" : ` ${t("로그인하면 기록이 계정에 남아요.")}`}</Text>
          <Text variant="h2" accessibilityRole="header" style={{ marginTop: 12 }}>{t("요리 도감")}</Text>
          <Text variant="body" color={p.muted}>{t("{total}가지 중 {n}가지를 만났어요.", { total: d.total, n: d.dishes.length })}</Text>
          <View style={styles.grid}>
            {d.dishes.map((x) => (
              <Pressable key={x.code} style={styles.cell} onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: x.slug } })} accessibilityRole="button" accessibilityLabel={`${l ? gt(x.name) : x.name}${x.cooked ? `, ${t("만들어 봤어요")}` : ""}`}>
                <Cover uri={x.photo} category="COOKING" style={styles.photo} rounded={14} />
                {x.cooked ? <View style={styles.spoon}><Text style={{ fontSize: 18 }} maxFontSizeMultiplier={1}>🥄</Text></View> : null}
                <Text center variant="bodyBold" style={{ fontSize: 15, lineHeight: 20 }}>{l ? gt(x.name) : x.name}</Text>
              </Pressable>
            ))}
            {Array.from({ length: Math.max(0, d.total - d.dishes.length) }, (_, i) => <View key={`q${i}`} style={styles.cell}><View style={[styles.photo, styles.none]}><Text variant="title" color="#8a7455">?</Text></View><Text center variant="caption" color={p.muted}>{t("아직")}</Text></View>)}
            {Array.from({ length: (3 - (Math.max(d.total, d.dishes.length) % 3)) % 3 }, (_, i) => <View key={`e${i}`} style={styles.cell} />)}
          </View>
        </>
      )}
    </Screen>
  );
}
const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cell: { flexBasis: "29%", flexGrow: 1, gap: 4 },
  photo: { width: "100%", aspectRatio: 4 / 3, borderRadius: 14 },
  none: { backgroundColor: "#f4ede2", alignItems: "center", justifyContent: "center" },
  spoon: { position: "absolute", right: 4, top: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
});
