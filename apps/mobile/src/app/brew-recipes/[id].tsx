import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { FERMENT_STYLES, type BrewRecipe, t } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { batchEmoji, batchKindLabel } from "@/lib/labels";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { ALCOHOL_BATCH_KINDS } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Checklist } from "@/ui/Checklist";
import { ConfirmSheet } from "@/ui/Confirm";
import { Field } from "@/ui/Field";
import { Screen, Section } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** 양조 레시피 상세: 재료 · 일정 · 좋아요 · 내 새 병으로 복사. */
export default function BrewRecipeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const res = useAsync(() => api.brewRecipes.get(Number(id)), [id, user?.id]);
  const [r, setR] = useState<BrewRecipe | null>(null);
  useEffect(() => setR(res.data ?? null), [res.data]);
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!r) {
    return (
      <Screen back title={t("양조 레시피")}>
        {res.loading ? <Skeleton height={260} /> : errorKind(res.error) === "notFound" ? <EmptyState icon="library-outline" title={t("레시피를 찾을 수 없어요")} body={t("올린 사람이 내렸을 수 있어요.")} /> : <ErrorState error={res.error} onRetry={res.reload} />}
      </Screen>
    );
  }
  const alcohol = ALCOHOL_BATCH_KINDS.includes(r.kind);
  if (alcohol && !adult) {
    return (
      <Screen back title={t("양조 레시피")}>
        <EmptyState icon="wine-outline" title={t("술 레시피는 성인 확인 뒤에 볼 수 있어요")} action={<SecondaryButton label={t("성인 확인하기")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")} />} />
      </Screen>
    );
  }
  const style = r.style ? FERMENT_STYLES.find((s) => s.code === r.style) : undefined;
  const toggleLike = async () => {
    if (!requireLogin(t("좋아요는 로그인하면 누를 수 있어요."))) return;
    const liked = r.likedByMe;
    setR({ ...r, likedByMe: !liked, likes: r.likes + (liked ? -1 : 1) });
    haptic.tap();
    try {
      await (liked ? api.brewRecipes.unlike(r.id) : api.brewRecipes.like(r.id));
    } catch (e) {
      setR(r);
      setMsg(errorMessage(e));
    }
  };
  const clone = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const b = await api.brewRecipes.clone(r.id, { name: name.trim() || undefined, startedAt: new Date().toISOString() });
      haptic.success();
      setConfirm(false);
      router.replace({ pathname: "/batch/[id]", params: { id: String(b.id) } });
    } catch (e) {
      setMsg(errorKind(e) === "plan" ? t("무료로는 발효 병을 3개까지 쓸 수 있어요. 끝낸 병을 정리하거나 구독해 주세요.") : errorMessage(e));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen
      back
      title={t("양조 레시피")}
      headline={{ soft: `${batchKindLabel[r.kind]}, ${r.author.displayName}`, strong: `${batchEmoji(r.kind)} ${r.name}` }}
      footer={<PrimaryButton label={t("내 새 병으로 복사")} onPress={() => requireLogin(t("복사하려면 로그인이 필요해요.")) && setConfirm(true)} />}
    >
      <Text variant="body">{r.summary}</Text>
      <View style={[styles.card, glass(p)]}>
        {style ? <Text variant="bodyBold">{t("스타일, {name}", { name: t(style.name) })}</Text> : null}
        <Text variant="body">
          {[r.volumeL ? `${r.volumeL}L` : "", r.og ? t("처음 비중 {v}", { v: r.og.toFixed(3) }) : "", r.fg ? t("마지막 비중 {v}", { v: r.fg.toFixed(3) }) : "", r.abv ? t("약 {abv}%", { abv: r.abv }) : ""].filter(Boolean).join(", ") || t("수치 기록 없음")}
        </Text>
        {r.abv ? (
          <Text variant="caption" color={p.muted}>
            {t("도수는 비중으로 셈한 추정이에요.")}
          </Text>
        ) : null}
        <SecondaryButton icon={r.likedByMe ? "heart" : "heart-outline"} label={t("좋아요 {n}", { n: r.likes })} onPress={toggleLike} />
        <Text variant="caption" color={p.muted}>
          {t("{n}명이 복사했어요", { n: r.clones })}
        </Text>
      </View>
      {msg ? (
        <Text variant="body" accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <Section title={t("재료")}>
        {r.ingredients.length ? (
          r.ingredients.map((i, k) => (
            <View key={k} style={styles.kv}>
              <Text variant="body" style={{ flex: 1 }}>
                {i.name}
              </Text>
              <Text variant="bodyBold">{i.grams ? `${i.grams}g` : (i.amount ?? "")}</Text>
            </View>
          ))
        ) : (
          <Text variant="body" color={p.muted}>
            {t("적힌 재료가 없어요.")}
          </Text>
        )}
      </Section>
      {r.timeline.length ? (
        <Section title={t("일정")}>
          <Checklist items={r.timeline.map((tl, k) => ({ key: String(k), title: tl.text, sub: tl.afterDays === 0 ? t("첫날") : t("{n}일째", { n: tl.afterDays }), state: "upcoming" as const }))} />
        </Section>
      ) : null}
      {alcohol ? (
        <Text variant="caption" color={p.muted}>
          {t("집에서 빚은 술은 판매할 수 없어요(주류 제조면허 필요). 증류는 다루지 않아요.")}
        </Text>
      ) : null}
      <ConfirmSheet
        visible={confirm}
        title={t("내 새 병으로 복사할까요?")}
        points={[t("재료와 일정이 오늘 시작하는 새 병으로 들어가요."), t("내 기록은 나만 봐요. 올린 사람에게는 복사 수만 알려져요.")]}
        confirmLabel={t("복사해서 시작")}
        busy={busy}
        onConfirm={clone}
        onCancel={() => setConfirm(false)}
      />
      {confirm ? null : <Field label={t("새 병 이름 (안 써도 돼요)")} value={name} onChangeText={setName} placeholder={r.name} maxLength={60} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 8 },
  kv: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
});
