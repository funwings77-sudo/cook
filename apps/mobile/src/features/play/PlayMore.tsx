import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { t, type CookPhoto, type PuzzleTalk } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { api, errorMessage } from "@/lib/api";
import { guestKey } from "@/lib/play";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton, TextButton } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";

/** 콘솔에서 켠 놀이만 보인다. 모두 꺼져 있으면 아무것도 그리지 않는다 */
export function PlayMore() {
  const { data: x } = useAsync(() => api.puzzles.extras(), []);
  if (!x || (!x.past && !x.week && !x.scramble)) return null;
  return (
    <View style={{ gap: 8, marginTop: 12 }}>
      <Text variant="h2" accessibilityRole="header">{t("더 놀기")}</Text>
      {x.past ? <SecondaryButton label={`📅 ${t("지난 문제")}`} onPress={() => router.push("/play-past")} /> : null}
      {x.week ? <SecondaryButton label={`🥘 ${t("이번 주 한 솥")}`} onPress={() => router.push("/play-week")} /> : null}
      {x.scramble ? <SecondaryButton label={`🔀 ${t("뒤죽박죽 조리법")}`} onPress={() => router.push("/play-scramble")} /> : null}
    </View>
  );
}

/** 문제 아래 한 줄 대화. 정답 이야기가 나오므로 끝까지 푼 사람에게만 보인다 */
export function PotTalk({ date }: { date: string }) {
  const p = usePalette();
  const user = useUser();
  const q = useAsync(async () => api.puzzles.talk(date, await guestKey()), [date, user?.id]);
  const [now, setNow] = useState<PuzzleTalk>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const d = now ?? q.data;
  if (!d) return null;
  const say = async () => {
    if (!requireLogin(t("로그인하면 한 줄을 남길 수 있어요.")) || !text.trim() || busy) return;
    setBusy(true);
    setErr("");
    try {
      setNow(await api.puzzles.say(date, text.trim()));
      setText("");
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10, marginTop: 12 }}>
      <Text variant="h2" accessibilityRole="header">{t("한 줄 이야기")}{d.count ? ` ${d.count}` : ""}</Text>
      <Field value={text} onChangeText={setText} maxLength={200} placeholder={t("이 요리, 먹어 봤나요?")} accessibilityLabel={t("한 줄 이야기")} returnKeyType="send" onSubmitEditing={say} />
      <SecondaryButton label={t("남기기")} onPress={say} disabled={busy} />
      {err ? <Text variant="body" accessibilityLiveRegion="polite">{err}</Text> : null}
      {d.items.length ? (
        d.items.map((a) => (
          <View key={a.id} style={[styles.line, glass(p)]}>
            <Text variant="caption" color={p.muted}>{a.author.displayName}</Text>
            <Text variant="body">{a.body}</Text>
          </View>
        ))
      ) : (
        <Text variant="body" color={p.muted}>{t("첫 한 줄을 남겨 주세요.")}</Text>
      )}
      {d.threadId ? <TextButton label={t("커뮤니티에서 모두 보기")} onPress={() => router.push({ pathname: "/community/[id]", params: { id: String(d.threadId) } })} /> : null}
    </View>
  );
}

/** 완성 사진 모음. 새것부터 나란히 — 순위나 점수를 붙이지 않는다 */
export function CookPhotos({ items, showDish = true }: { items: CookPhoto[]; showDish?: boolean }) {
  const p = usePalette();
  return (
    <View style={styles.grid}>
      {items.map((x) => (
        <Pressable key={x.cook.id} style={styles.cell} onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(x.recipeId) } })} accessibilityRole="button" accessibilityLabel={t("{name} 완성 사진", { name: x.recipeTitle })}>
          <Image source={x.cook.photoUrl} style={styles.photo} contentFit="cover" />
          {showDish ? <Text variant="bodyBold" numberOfLines={1}>{flagEmoji(x.country)} {x.recipeTitle}</Text> : null}
          {x.cook.comment ? <Text variant="caption" numberOfLines={2}>{x.cook.comment}</Text> : null}
          <Text variant="caption" color={p.muted}>{x.cook.user.displayName}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  cell: { flexBasis: "46%", flexGrow: 1, maxWidth: "49%", gap: 2 },
  photo: { width: "100%", aspectRatio: 1, borderRadius: 18 },
});
