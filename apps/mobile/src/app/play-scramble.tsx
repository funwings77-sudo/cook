import { useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t, type ScrambleCheck } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { POT } from "@/features/play/PotCard";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, TextButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";

/** 뒤죽박죽 조리법: 단계를 차례대로 누른다. 판정은 서버가 한다 */
export default function PlayScramble() {
  const p = usePalette();
  const q = useAsync(async () => (await api.puzzles.scramble()) ?? null, []);
  const [order, setOrder] = useState<number[]>([]);
  const [res, setRes] = useState<ScrambleCheck>();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const s = q.data;
  const tap = (i: number) => {
    if (res?.done) return;
    haptic.tap();
    setRes(undefined);
    setMsg("");
    setOrder((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));
  };
  const check = async () => {
    if (!s || busy) return;
    setBusy(true);
    try {
      const r = await api.puzzles.checkScramble(s.id, order);
      const text = r.done ? t("순서를 모두 맞혔어요!") : t("{n}개가 제자리예요. 나머지를 다시 눌러 바꿔요.", { n: r.right.filter(Boolean).length });
      if (r.done) haptic.success();
      setRes(r);
      setMsg(text);
      AccessibilityInfo.announceForAccessibility(text);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen back title={t("뒤죽박죽 조리법")} headline={{ strong: t("먼저 하는 일부터 눌러요") }} subtitle={s ? `${flagEmoji(s.country)} ${s.title}` : undefined}>
      {q.error && !s ? <ErrorState error={q.error} onRetry={q.reload} /> : s === undefined ? <Skeleton height={320} radius={24} /> : !s ? <EmptyState icon="shuffle-outline" title={t("오늘 문제를 준비하고 있어요")} body={t("내일 다시 들러 주세요.")} /> : (
        <>
          {s.steps.map((x, i) => {
            const at = order.indexOf(i);
            const ok = res && at >= 0 ? res.right[at] : undefined;
            return (
              <Pressable key={i} onPress={() => tap(i)} accessibilityRole="button" accessibilityState={{ selected: at >= 0 }} accessibilityLabel={`${at >= 0 ? `${at + 1}. ` : ""}${x}${ok === undefined ? "" : `, ${ok ? t("맞아요") : t("다른 자리예요")}`}`}
                style={({ pressed }) => [styles.row, glass(p, pressed), at >= 0 && { borderColor: p.text }]}>
                <View style={styles.no}><Text variant="bodyBold" color={POT.white}>{at >= 0 ? String(at + 1) : ""}</Text></View>
                <Text variant="body" style={{ flex: 1 }}>{x}</Text>
                {ok === undefined ? null : <Text variant="bodyBold">{ok ? "✓" : "↻"}</Text>}
              </Pressable>
            );
          })}
          {msg ? <Text variant="bodyBold" center>{msg}</Text> : null}
          {res?.done && res.recipe ? <PrimaryButton large label={t("이 요리 만들기")} onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(res.recipe!.id) } })} />
            : <PrimaryButton large label={t("순서 확인하기")} disabled={busy || order.length !== s.steps.length} onPress={check} />}
          {order.length && !res?.done ? <TextButton label={t("처음부터")} onPress={() => { setOrder([]); setRes(undefined); setMsg(""); }} /> : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start", minHeight: 64, borderWidth: 2, borderRadius: 18, padding: 14 },
  no: { width: 32, height: 32, borderRadius: 16, backgroundColor: POT.bg, alignItems: "center", justifyContent: "center" },
});
