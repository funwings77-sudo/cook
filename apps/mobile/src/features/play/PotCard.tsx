import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { puzzleWord, t, type PuzzleState, type PuzzleStreak } from "@sotdam/shared";
import { api } from "@/lib/api";
import { guestKey, localStreak } from "@/lib/play";
import { useUser } from "@/lib/session";
import { Text } from "@/ui/Text";
import { fonts } from "@/ui/theme";

export const POT = { bg: "#1d1715", egg: "#ffd23f", option: "#3a302c", white: "#ffffff" } as const;

/** 홈 맨 위 '오늘의 한 솥' 카드: 첫 재료를 보여 주고 바로 풀러 간다. 낼 문제가 없거나 못 받으면 그리지 않는다 */
export function PotCard() {
  const user = useUser();
  const [s, setS] = useState<PuzzleState>();
  const [guest, setGuest] = useState<PuzzleStreak>();
  // 풀고 돌아오면 바로 결과로 바뀌게, 화면이 보일 때마다 새로 받는다
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const n = await api.puzzles.today(await guestKey());
        const g = n && !n.streak ? await localStreak(n.date) : undefined;
        if (alive) {
          setS(n);
          setGuest(g);
        }
      })().catch(() => undefined);
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]),
  );
  if (!s) return null;
  const end = s.state === "WON" || s.state === "LOST";
  const streak = (s.streak ?? guest)?.current ?? 0;
  const head = s.state === "WON" ? t("맞혔어요! {n}점", { n: s.score }) : s.state === "LOST" ? t("오늘의 정답은 {name}", { name: s.answer?.name ?? "" }) : t("어떤 요리일까요?");
  return (
    <Pressable onPress={() => router.push("/play")} accessibilityRole="button" accessibilityLabel={`${t("오늘의 한 솥")}. ${head}${end ? "" : ` ${s.clues.map((c) => puzzleWord(s, c)).join(", ")}`}`}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" color={POT.egg} style={{ fontFamily: fonts.bold }}>
            {t("오늘의 한 솥")}
            {streak > 1 ? ` · ${t("{n}일째", { n: streak })}` : ""}
          </Text>
          <Text variant="h2" color={POT.white}>{head}</Text>
        </View>
        <Text style={{ fontSize: 44, lineHeight: 54 }}>🍲</Text>
      </View>
      <View style={styles.row}>
        {!end ? s.clues.map((c) => <Clue key={c} label={puzzleWord(s, c)} />) : null}
        {!end ? <Clue /> : null}
        <View style={{ flex: 1 }} />
        <View style={styles.go}>
          <Text variant="bodyBold" color={POT.bg}>{end ? t("정답 보기") : s.state === "PLAYING" ? t("이어서 풀기") : t("맞혀 보기")}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/** 재료 조각. 이름이 없으면 아직 안 연 재료(?) */
export function Clue({ label }: { label?: string }) {
  return (
    <View style={[styles.clue, label ? { backgroundColor: POT.white } : styles.closed]}>
      <Text variant="bodyBold" color={label ? POT.bg : POT.white}>{label ?? "?"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: POT.bg, borderRadius: 24, padding: 18, gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  clue: { minHeight: 38, borderRadius: 19, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
  closed: { borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.5)" },
  go: { backgroundColor: POT.egg, borderRadius: 22, minHeight: 44, paddingHorizontal: 18, justifyContent: "center" },
});
