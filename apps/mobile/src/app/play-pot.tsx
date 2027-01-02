import { useEffect, useState } from "react";
import { AccessibilityInfo, Linking, Pressable, Share, StyleSheet, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ApiClientError, cluesSeen, countryName, puzzleShareText, puzzleWord, t, type PuzzleState } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { Clue, POT } from "@/features/play/PotCard";
import { PlayMore, PotTalk } from "@/features/play/PlayMore";
import { Tray } from "@/features/play/Tray";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel } from "@/lib/labels";
import { guestKey, rememberPlayed } from "@/lib/play";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

const SHARE_URL = "https://sotdam.vercel.app/play/pot";

/** 오늘의 한 솥: 재료를 하나씩 보며 요리 맞히기. 판정은 서버가 하고, 푸는 동안 광고나 팝업은 없다 */
export default function PlayPot() {
  const p = usePalette();
  const user = useUser();
  /** 지난 문제면 그 날짜 */
  const { past } = useLocalSearchParams<{ past?: string }>();
  const q = useAsync(async () => (await api.puzzles.today(await guestKey(), past)) ?? null, [user?.id, past]);
  const [now, setNow] = useState<PuzzleState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => setNow(null), [q.data]);
  const s = now ?? q.data;
  const end = s?.state === "WON" || s?.state === "LOST";
  useEffect(() => {
    if (s && end && !user && !past) void rememberPlayed(s.date);
  }, [s, end, user, past]);
  const { height } = useWindowDimensions();
  const tray = useAsync(async () => api.play.today(await guestKey()), [user?.id, s?.date], !!end && !past);

  const act = async (fn: (key: string) => Promise<PuzzleState>, after: (n: PuzzleState) => string) => {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const n = await fn(await guestKey());
      const text = after(n);
      if (n.state === "WON") haptic.success();
      else haptic.tap();
      setNow(n);
      setMsg(text);
      AccessibilityInfo.announceForAccessibility(text);
    } catch (e) {
      setMsg(errorMessage(e));
      if (e instanceof ApiClientError && e.status === 409) q.reload(); // 자정이 지나 새 문제가 나왔다
    } finally {
      setBusy(false);
    }
  };
  const hint = () => s && act((guest) => api.puzzles.hint({ guest, date: s.date, shown: s.clues.length, past: !!past }), (n) => t("새 재료: {name}", { name: puzzleWord(n, n.clues[n.clues.length - 1]) }));
  const guess = (choice: string) =>
    s &&
    act((guest) => api.puzzles.guess({ guest, date: s.date, choice, past: !!past }), (n) =>
      n.state === "WON" ? (n.easy ? t("재료 {n}개 보고 맞혔어요", { n: cluesSeen(n) }) : t("맞혔어요! {n}점", { n: n.score })) : n.state === "LOST" ? t("아쉬워요. 정답을 알려 드릴게요.") : t("{name}은(는) 아니에요. 재료를 하나 더 열었어요.", { name: puzzleWord(n, choice) }),
    );
  const share = async () => {
    if (!s) return;
    const n = cluesSeen(s);
    const result = s.easy ? (s.state === "WON" ? t("재료 {n}개 보고 맞혔어요", { n }) : t("재료 {n}개 보고 정답을 확인했어요", { n })) : s.state === "WON" ? t("{score}점, 재료 {n}개 보고 정답", { score: s.score, n }) : t("{score}점, 재료 {n}개 보고 실패", { score: 0, n });
    await Share.share({ message: puzzleShareText(s, { title: t("솥담 오늘의 한 솥"), result }, SHARE_URL) }).catch(() => undefined);
  };
  const r = s?.answer?.recipe;
  const cook = async () => {
    if (!s || !r) return;
    guestKey().then((guest) => api.puzzles.open({ guest, date: s.date })).catch(() => undefined);
    router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } });
  };

  return (
    <Screen back title={past ? t("지난 문제") : t("오늘의 한 솥")} headline={{ soft: past ? dayLabel(past) : undefined, strong: end ? t("오늘의 요리를 알아봤어요") : t("어떤 요리일까요?") }} subtitle={end ? undefined : s?.easy ? t("재료를 보고 어떤 요리인지 골라 보세요.") : t("재료를 적게 보고 맞힐수록 점수가 높아요.")}>
      {q.loading && !s ? (
        <Skeleton height={480} radius={24} />
      ) : q.error && !s ? (
        <ErrorState error={q.error} onRetry={q.reload} />
      ) : !s ? (
        <EmptyState icon="restaurant-outline" title={t("오늘 문제를 준비하고 있어요")} body={t("내일 다시 들러 주세요.")} />
      ) : (
        <>
          <View style={styles.pot}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text variant="bodyBold" color={POT.white}>{s.easy ? (s.state === "WON" ? t("재료 {n}개 보고 맞혔어요", { n: cluesSeen(s) }) : end ? t("재료 {n}개 보고 정답을 확인했어요", { n: cluesSeen(s) }) : t("재료 {n}개를 보고 있어요", { n: s.clues.length })) : s.state === "LOST" ? t("0점") : end ? t("{n}점", { n: s.score }) : t("지금 맞히면 {n}점", { n: s.score })}</Text>
              {!end ? <Text variant="bodyBold" color={POT.egg}>{t("기회 {n}번", { n: s.triesLeft })}</Text> : null}
            </View>
            <View style={styles.clues} accessible accessibilityLabel={`${t("재료")}: ${s.clues.map((c) => puzzleWord(s, c)).join(", ")}`}>
              {s.clues.map((c) => <Clue key={c} label={puzzleWord(s, c)} />)}
              {Array.from({ length: s.total - s.clues.length }, (_, i) => <Clue key={`q${i}`} />)}
            </View>
            <Text center style={{ fontSize: 64, lineHeight: 78 }}>🍲</Text>
            {!end ? (
              <>
                <View style={styles.options}>
                  {s.options.map((o) => {
                    const no = s.wrong.includes(o);
                    return (
                      <Pressable key={o} disabled={no || busy} onPress={() => guess(o)} accessibilityRole="button" accessibilityLabel={no ? t("{name}, 아니에요", { name: puzzleWord(s, o) }) : puzzleWord(s, o)} accessibilityState={{ disabled: no }}
                        style={({ pressed }) => [styles.option, no ? styles.wrong : { backgroundColor: POT.option }, pressed && { opacity: 0.8 }]}>
                        <Text variant="bodyBold" center color={no ? "rgba(255,255,255,0.6)" : POT.white} style={no ? { textDecorationLine: "line-through" } : undefined}>{puzzleWord(s, o)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {s.clues.length < s.total ? (
                  <Pressable onPress={hint} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.hint, { opacity: pressed ? 0.85 : 1 }]}>
                    <Text variant="bodyBold" color={POT.bg}>{s.easy ? t("재료 하나 더 보기") : t("재료 하나 더 보기 (15점 줄어요)")}</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
            {msg ? <Text variant="bodyBold" center color={POT.white}>{msg}</Text> : null}
          </View>

          {end && s.answer ? (
            <View style={{ gap: 12 }}>
              {r ? <Cover uri={r.coverUrl} category={r.category} style={[styles.photo, { maxWidth: Math.round(height * 0.45) }]} rounded={24} /> : null}
              <Text variant="bodyBold" color={p.muted}>{flagEmoji(s.answer.country)} {countryName[s.answer.country] ?? s.answer.country}</Text>
              <Text variant="title" accessibilityRole="header">{s.answer.name}</Text>
              <Text variant="body">{s.answer.story}</Text>
              {r ? <PrimaryButton large label={t("이 요리 만들기")} onPress={cook} /> : null}
              {r?.source ? (
                <Text variant="caption" color={p.muted}>{t("레시피 출처: {name}", { name: r.source.name })} · {r.source.license}</Text>
              ) : null}
              {r?.source?.url ? <TextButton label={t("원문 보기")} onPress={() => void Linking.openURL(r.source!.url!).catch(() => undefined)} /> : null}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <SecondaryButton label={t("결과 공유")} icon="share-outline" onPress={share} style={{ flex: 1 }} />
                <SecondaryButton label={t("내 여권 보기")} onPress={() => router.push("/passport")} style={{ flex: 1 }} />
              </View>
              {!past ? <Text variant="caption" center color={p.muted}>{t("다음 문제는 밤 12시에 나와요(한국 시간).")}</Text> : null}
              <PotTalk date={s.date} />
              {tray.data ? <Tray tray={tray.data.tray} /> : null}
              <SecondaryButton label={t("다른 놀이 하나 더")} onPress={() => router.push("/play")} />
              <PlayMore />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pot: { backgroundColor: POT.bg, borderRadius: 24, padding: 18, gap: 14 },
  clues: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, minHeight: 84 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { flexBasis: "47%", flexGrow: 1, minHeight: 56, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  wrong: { borderWidth: 1, borderColor: "rgba(255,255,255,0.25)" },
  hint: { minHeight: 56, borderRadius: 28, backgroundColor: POT.egg, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  photo: { width: "100%", aspectRatio: 4 / 3, alignSelf: "center" },
});
