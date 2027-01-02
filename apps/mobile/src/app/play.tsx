import { useCallback, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { t } from "@sotdam/shared";
import { GAME_GROUPS, gameOf, gamesFor, gt, isWeekend, todayGame } from "@sotdam/shared/games";
import { GameArt } from "@/features/play/GameCanvas";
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
import { usePalette } from "@/ui/theme";

const INK = "#1f1810";
const open = (code: string) => router.push({ pathname: "/play-game", params: { code } });

/** 놀이방: 오늘의 놀이 → 묶음 바로 가기 · 아무거나 → 세 칸 메뉴 */
export default function PlayRoom() {
  const p = usePalette(), user = useUser(), l = useGameLocale();
  const q = useAsync(async () => api.play.today(await guestKey()), [user?.id]), d = q.data, { reload } = q;
  useFocusEffect(useCallback(() => { flushPlay(); reload(); }, [reload]));
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null), at = useRef<Record<string, number>>({});

  if (l === false) return <Screen back title={t("놀이방")}><PotCard /><PlayMore /></Screen>; // 아직 놀이 글이 없는 언어
  const hidden = d?.hidden ?? [], all = l ? gamesFor(l).filter((g) => !hidden.includes(g.code)) : [];
  const today = l && d ? gameOf(todayGame(d.date, l, d.game)) : undefined, g = today && (all.includes(today) ? today : all[0]), tint = GAME_GROUPS.find((x) => x.code === g?.group)?.tint;
  return (
    <Screen back title={t("놀이방")} scroll={false}>
      <ScrollView ref={scroll} contentContainerStyle={{ gap: 16, paddingBottom: 48 }} showsVerticalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentInsetAdjustmentBehavior="never">
        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          <View style={{ gap: 4 }}><Text variant="display" accessibilityRole="header">{t("1분만 놀고 가세요")}</Text><Text variant="body" color={p.muted}>{t("로그인 없이 누르기만 하면 돼요.")}</Text></View>
          {g ? (
            <Pressable onPress={() => open(g.code)} accessibilityRole="button" style={({ pressed }) => [styles.today, { backgroundColor: tint, opacity: pressed ? 0.9 : 1 }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="bodyBold" color={INK}>{t("오늘의 놀이")}</Text>
                <Text variant="title" color={INK}>{gt(g.title)}{g.code === "cup" && d && isWeekend(d.date) ? ` · ${t("주말 편")}` : ""}</Text>
                <Text variant="body" color={INK}>{gt(g.fun)}</Text>
                <View style={styles.go}><Text variant="bodyBold" color="#402d00">{t("바로 하기")}</Text></View>
              </View>
              <GameArt n={g.art} size={92} />
            </Pressable>
          ) : <Skeleton height={190} radius={24} />}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          <Pressable disabled={!all.length} onPress={() => open(all[Math.floor(Math.random() * all.length)].code)} accessibilityRole="button" style={[styles.chip, { backgroundColor: "#1d1715" }]}><Text variant="bodyBold" color="#fff">{t("아무거나")}</Text></Pressable>
          {GAME_GROUPS.map((x) => <Pressable key={x.code} onPress={() => scroll.current?.scrollTo({ y: at.current[x.code] ?? 0, animated: true })} accessibilityRole="button" style={[styles.chip, { backgroundColor: x.tint }]}><Text variant="bodyBold" color={INK}>{l ? gt(x.title) : x.title}</Text></Pressable>)}
        </ScrollView>
        <View style={{ paddingHorizontal: 20, gap: 12 }}>
          <PotCard />
          {d ? <><Tray tray={d.tray} /><SecondaryButton label={t("내 기록과 요리 도감")} onPress={() => router.push("/play-record")} /></> : null}
        </View>
        {GAME_GROUPS.map((x) => {
          const list = all.filter((y) => y.group === x.code);
          return list.length ? (
            <View key={x.code} onLayout={(e: LayoutChangeEvent) => { at.current[x.code] = e.nativeEvent.layout.y; }} style={{ paddingHorizontal: 20, paddingTop: 8, gap: 10 }}>
              <View accessible accessibilityRole="header" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 8 }}><Text variant="h2">{gt(x.title)}</Text><Text variant="caption" color={p.muted}>{gt(x.sub)}</Text></View>
              <View style={styles.grid}>
                {list.map((y) => (
                  <Pressable key={y.code} onPress={() => open(y.code)} accessibilityRole="button" style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.85 : 1 }]}>
                    <View style={[styles.icon, { backgroundColor: x.tint }]}><GameArt n={y.art} size={40} /></View>
                    <Text center color={INK} variant="bodyBold" style={{ fontSize: 15, lineHeight: 20 }}>{gt(y.title)}</Text>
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
  today: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 24, padding: 20 },
  go: { alignSelf: "flex-start", marginTop: 8, minHeight: 48, borderRadius: 24, paddingHorizontal: 22, justifyContent: "center", backgroundColor: "#f5b71e" },
  chip: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { flexBasis: "30%", flexGrow: 1, minHeight: 112, borderRadius: 18, borderWidth: 1, borderColor: "#e9e2d6", backgroundColor: "#fff", alignItems: "center", gap: 8, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 4 },
  icon: { width: 56, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
