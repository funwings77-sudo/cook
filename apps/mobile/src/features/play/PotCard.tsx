import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { cluesSeen, puzzleWord, t, type PuzzleState } from "@sotdam/shared";
import { api } from "@/lib/api";
import { guestKey } from "@/lib/play";
import { useUser } from "@/lib/session";
import { Text } from "@/ui/Text";
import { fonts } from "@/ui/theme";

/** 놀이 색(DESIGN §28): 옅은 노랑 판 · 노랑 단추 · 흰 보기 칸, 글자는 모두 짙은 색 */
export const POT = { bg: "#fff5d9", egg: "#f7be2b", option: "#ffffff", white: "#ffffff", ink: "#1b1a18" } as const;

/** 홈 맨 위 '오늘의 한 솥' 카드: 첫 재료를 보여 주고 바로 풀러 간다. 낼 문제가 없거나 못 받으면 그리지 않는다 */
export function PotCard() {
  const user = useUser();
  const [s, setS] = useState<PuzzleState>();
  // 풀고 돌아오면 바로 결과로 바뀌게, 화면이 보일 때마다 새로 받는다
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const n = await api.puzzles.today(await guestKey());
        if (alive) setS(n);
      })().catch(() => undefined);
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]),
  );
  if (!s) return null;
  const end = s.state === "WON" || s.state === "LOST";
  const head = s.state === "WON" ? (s.easy ? t("재료 {n}개 보고 맞혔어요", { n: cluesSeen(s) }) : t("맞혔어요! {n}점", { n: s.score })) : s.state === "LOST" ? t("오늘의 정답은 {name}", { name: s.answer?.name ?? "" }) : t("어떤 요리일까요?");
  return (
    <Pressable onPress={() => router.push("/play-pot")} accessibilityRole="button" accessibilityLabel={`${t("오늘의 한 솥")}. ${head}${end ? "" : ` ${s.clues.map((c) => puzzleWord(s, c)).join(", ")}`}`}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }]}>
      <View style={{ flex: 1 }}>
          <Text variant="caption" color="#6e6b65">
            {t("오늘의 한 솥")}
          </Text>
          <Text variant="number">{head}</Text>
        {!end ? <View style={styles.row}>
        {s.clues.map((c) => <Clue key={c} label={puzzleWord(s, c)} />)}
          <Clue />
        </View> : null}
      </View>
        <View style={styles.go}>
          <Text variant="bodyBold" style={{ fontSize: 15 }}>{end ? t("정답 보기") : s.state === "PLAYING" ? t("이어서 풀기") : t("맞혀 보기")}</Text>
        </View>
    </Pressable>
  );
}

/** 재료 조각. 이름이 없으면 아직 안 연 재료(?) */
export function Clue({ label }: { label?: string }) {
  return (
    <View style={[styles.clue, label ? { backgroundColor: POT.white } : styles.closed]}>
      <Text variant="caption" style={label ? { fontFamily: fonts.semibold } : undefined}>{label ?? "?"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "#fff5d9", borderRadius: 22, paddingVertical: 16, paddingLeft: 18, paddingRight: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 9 },
  clue: { minHeight: 30, minWidth: 30, borderRadius: 10, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  closed: { paddingHorizontal: 0, borderWidth: 1, borderStyle: "dashed", borderColor: "#b9a566" },
  go: { backgroundColor: "#f7be2b", borderRadius: 14, minHeight: 46, paddingHorizontal: 16, justifyContent: "center" },
});
