import { useCallback, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { gameIcon, t } from "@sotdam/shared";
import { GAME_GROUPS, gameOf, gamesFor, gt, isWeekend, todayGame } from "@sotdam/shared/games";
import { PlayMore } from "@/features/play/PlayMore";
import { PotCard } from "@/features/play/PotCard";
import { Tray } from "@/features/play/Tray";
import { api } from "@/lib/api";
import { guestKey } from "@/lib/play";
import { flushPlay, useGameLocale } from "@/lib/playRoom";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, usePalette } from "@/ui/theme";
import { Ic } from "@/ui/Icon";

const open = (code: string) => router.push({ pathname: "/play-game", params: { code } });

/** 놀이방: 오늘의 놀이 → 묶음 바로 가기 · 아무거나 → 세 칸 메뉴 */
export default function PlayRoom() {
  const p = usePalette(), user = useUser(), l = useGameLocale();
  const q = useAsync(async () => api.play.today(await guestKey()), [user?.id]), d = q.data, { reload } = q;
  useFocusEffect(useCallback(() => { flushPlay(); reload(); }, [reload]));
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null), at = useRef<Record<string, number>>({});

  if (l === false) return <Screen back title={t("놀이방")}><PotCard /><PlayMore /></Screen>; // 아직 놀이 글이 없는 언어
  const hidden = d?.hidden ?? [], all = l ? gamesFor(l).filter((g) => !hidden.includes(g.code)) : [];
  const today = l && d ? gameOf(todayGame(d.date, l, d.game)) : undefined, g = today && (all.includes(today) ? today : all[0]);
  return (
    <Screen back title={t("놀이방")} scroll={false}>
      <ScrollView ref={scroll} contentContainerStyle={{ gap: 16, paddingBottom: 48 }} showsVerticalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentInsetAdjustmentBehavior="never">
        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          <View style={{ gap: 4 }}><Text variant="display" accessibilityRole="header">{t("1분만 놀고 가세요")}</Text><Text variant="body" color={p.muted}>{t("로그인 없이 누르기만 하면 돼요.")}</Text></View>
          {g ? (
            <Pressable onPress={() => open(g.code)} accessibilityRole="button" style={({ pressed }) => [styles.today, { backgroundColor: p.accentSoft, opacity: pressed ? 0.9 : 1 }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="caption" color={p.muted}>{t("오늘의 놀이")}</Text>
                <Text variant="serif">{gt(g.title)}{g.code === "cup" && d && isWeekend(d.date) ? `, ${t("주말 편")}` : ""}</Text>
                <Text variant="body" color={p.muted} style={{ lineHeight: 22 }}>{gt(g.fun)}</Text>
                <View style={styles.go}><Text variant="bodyBold" style={{ fontSize: 15 }}>{t("바로 하기")}</Text></View>
              </View>
              <View style={styles.art}><Ic name={gameIcon(g.code)} size={44} /></View>
            </Pressable>
          ) : <Skeleton height={190} radius={24} />}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          <Pressable disabled={!all.length} onPress={() => open(all[Math.floor(Math.random() * all.length)].code)} accessibilityRole="button" style={[styles.chip, { backgroundColor: p.accent, borderColor: p.accent }]}><Text variant="bodyBold" style={{ fontSize: 15 }}>{t("아무거나")}</Text></Pressable>
          {GAME_GROUPS.map((x) => <Pressable key={x.code} onPress={() => scroll.current?.scrollTo({ y: at.current[x.code] ?? 0, animated: true })} accessibilityRole="button" style={styles.chip}><Text variant="body">{l ? gt(x.title) : x.title}</Text></Pressable>)}
        </ScrollView>
        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          <PotCard />
          {d ? <><Tray tray={d.tray} /><SecondaryButton icon="trophy-outline" label={t("내 기록과 요리 도감")} onPress={() => router.push("/play-record")} /></> : null}
        </View>
        {GAME_GROUPS.map((x) => {
          const list = all.filter((y) => y.group === x.code);
          return list.length ? (
            <View key={x.code} onLayout={(e: LayoutChangeEvent) => { at.current[x.code] = e.nativeEvent.layout.y; }} style={{ paddingHorizontal: 20, paddingTop: 8, gap: 10 }}>
              <View accessible accessibilityRole="header" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 8 }}><Text variant="h2">{gt(x.title)}</Text><Text variant="caption" color={p.muted}>{gt(x.sub)}</Text></View>
              <View style={styles.grid}>
                {list.map((y) => (
                  <Pressable key={y.code} onPress={() => open(y.code)} accessibilityRole="button" style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.85 : 1 }]}>
                    <Ic name={gameIcon(y.code)} size={23} />
                    <Text center variant="caption" style={{ fontFamily: fonts.semibold, lineHeight: 19, letterSpacing: -0.4 }}>{gt(y.title)}</Text>
                  </Pressable>
                ))}
                {Array.from({ length: (3 - (list.length % 3)) % 3 }, (_, i) => <View key={`e${i}`} style={[styles.tile, { borderWidth: 0, backgroundColor: "transparent" }]} />)}
              </View>
            </View>
          ) : null;
        })}
        <View style={{ paddingHorizontal: 20 }}><PlayMore /></View>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  today: { flexDirection: "row", alignItems: "center", gap: 16, borderRadius: 24, padding: 20 },
  art: { width: 96, height: 96, borderRadius: 48, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  go: { alignSelf: "flex-start", marginTop: 10, minHeight: 44, borderRadius: 14, paddingHorizontal: 17, justifyContent: "center", backgroundColor: "#f7be2b" },
  chip: { height: 42, borderRadius: 14, borderWidth: 1, borderColor: "#eceae6", backgroundColor: "#f7f6f4", paddingHorizontal: 16, justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { flexBasis: "30%", flexGrow: 1, borderRadius: 20, backgroundColor: "#f7f6f4", alignItems: "center", gap: 9, paddingTop: 17, paddingBottom: 15, paddingHorizontal: 4 },
});
