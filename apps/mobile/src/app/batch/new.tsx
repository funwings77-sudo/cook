import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import type { BatchKind } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { BATCH_KINDS, batchEmoji, batchKindLabel, GRAVITY_KINDS, LIQUOR_KINDS } from "@/lib/labels";
import { syncBatchNotifications } from "@/lib/notifications";
import { useIsAdult } from "@/lib/session";
import { IconButton, PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field, NumField, num } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { t, tk } from "@sotdam/shared";

const IDEAS: Partial<Record<BatchKind, string[]>> = {
  KIMCHI: [tk("배추김치"), tk("깍두기"), tk("백김치")],
  JANG: [tk("된장"), tk("고추장")],
  SOURDOUGH_STARTER: [tk("호밀 스타터"), tk("통밀 르방")],
  MAKGEOLLI: [tk("단양주 막걸리"), tk("이양주")],
  KOMBUCHA: [tk("홍차 콤부차")],
};
const FEEDS = [12, 24, 48];

/** 발효 병 시작: 종류 · 처음 비중(OG) · 먹이 주기 · 내 일정. 만들면 할 일마다 알림을 건다. */
export default function NewBatch() {
  const p = usePalette();
  const adult = useIsAdult();
  const [kind, setKind] = useState<BatchKind>("KIMCHI");
  const [name, setName] = useState("");
  const [og, setOg] = useState("");
  const [fg, setFg] = useState("");
  const [feed, setFeed] = useState<number>(24);
  const [steps, setSteps] = useState<{ afterDays: string; text: string }[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const kinds = BATCH_KINDS.filter((k) => adult || !LIQUOR_KINDS.includes(k));
  const gravity = GRAVITY_KINDS.includes(kind);
  const starter = kind === "SOURDOUGH_STARTER";

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const timeline = steps.filter((s) => s.text.trim() && num(s.afterDays) !== undefined).map((s) => ({ afterDays: num(s.afterDays)!, text: s.text.trim() }));
      const b = await api.batches.createV3({
        name: name.trim(),
        kind,
        startedAt: new Date().toISOString(),
        og: gravity ? num(og) : undefined,
        targetFg: gravity ? num(fg) : undefined,
        feedEveryHours: starter ? feed : undefined,
        timeline: timeline.length ? timeline : undefined,
      });
      const all = await api.batches.list().catch(() => [b]);
      await syncBatchNotifications(all.some((x) => x.id === b.id) ? all : [...all, b], true);
      haptic.success();
      router.replace({ pathname: "/batch/[id]", params: { id: String(b.id) } });
    } catch (e) {
      const k = errorKind(e);
      if (k === "limit" || k === "plan") {
        router.replace({ pathname: "/paywall", params: { reason: "batch" } });
        return;
      }
      setErr(k === "adult" ? t("술 기록은 성인 확인 뒤에 할 수 있어요.") : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen back title={t("새 병")} headline={{ soft: t("오늘부터"), strong: t("새 병을 담가요") }} subtitle={t("무엇을 담갔나요? 날짜를 세고 할 일을 알려 드려요.")} footer={<PrimaryButton label={t("오늘부터 시작")} onPress={create} disabled={!name.trim()} loading={busy} />}>
        <Text variant="bodyBold">{t("종류")}</Text>
        <View style={styles.wrap}>
          {kinds.map((k) => (
            <Chip key={k} label={batchKindLabel[k]} emoji={batchEmoji(k)} selected={kind === k} onPress={() => setKind(k)} />
          ))}
        </View>
        {!adult ? (
          <TextButton label={t("막걸리·과실주 같은 술은 성인 확인 뒤에 기록할 수 있어요")} onPress={() => router.push("/adult-verify")} />
        ) : null}

        <Field label={t("이름")} placeholder={t("예: 배추김치")} value={name} onChangeText={setName} maxLength={40} />
        {IDEAS[kind] ? (
          <View style={styles.wrap}>
            {IDEAS[kind]!.map((i) => (
              <Chip key={i} label={t(i)} selected={name === t(i)} onPress={() => setName(t(i))} />
            ))}
          </View>
        ) : null}

        {starter ? (
          <View style={{ gap: 8 }}>
            <Text variant="bodyBold">{t("먹이 주기")}</Text>
            <View style={styles.wrap}>
              {FEEDS.map((h) => (
                <Chip key={h} label={h === 24 ? t("하루에 한 번") : h === 12 ? t("12시간마다") : t("이틀에 한 번")} selected={feed === h} onPress={() => setFeed(h)} />
              ))}
            </View>
            <Text variant="caption" color={p.muted}>
              {t("먹이 줄 시간이 되면 알림으로 알려 드려요.")}
            </Text>
          </View>
        ) : null}

        {gravity ? (
          <View style={{ gap: 8 }}>
            <Text variant="bodyBold">{t("비중계가 있다면 (안 써도 돼요)")}</Text>
            <View style={styles.two}>
              <View style={{ flex: 1 }}>
                <NumField label={t("처음 비중(OG)")} value={og} onChange={setOg} placeholder={t("예: 1.080")} />
              </View>
              <View style={{ flex: 1 }}>
                <NumField label={t("목표 비중(FG)")} value={fg} onChange={setFg} placeholder={t("예: 1.000")} />
              </View>
            </View>
            <Text variant="caption" color={p.muted}>
              {t("비중을 적으면 도수와 발효 흐름을 추정해 드려요.")}
            </Text>
          </View>
        ) : null}

        <TextButton label={more ? t("내 일정 닫기") : t("내 일정 직접 쓰기 (자세히)")} onPress={() => setMore(!more)} />
        {more ? (
          <View style={[styles.box, glass(p)]}>
            <Text variant="caption" color={p.muted}>
              {t("비워 두면 종류에 맞는 기본 일정을 써요.")}
            </Text>
            {steps.map((s, i) => (
              <View key={i} style={styles.stepRow}>
                <View style={{ width: 90 }}>
                  <NumField label={t("며칠 뒤")} value={s.afterDays} onChange={(v) => setSteps((l) => l.map((x, k) => (k === i ? { ...x, afterDays: v } : x)))} decimal={false} />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label={t("할 일")} value={s.text} onChangeText={(v) => setSteps((l) => l.map((x, k) => (k === i ? { ...x, text: v } : x)))} placeholder={t("예: 맛보고 냉장고로")} />
                </View>
                <IconButton icon="close" label={t("{n}번째 일정 빼기", { n: i + 1 })} onPress={() => setSteps((l) => l.filter((_, k) => k !== i))} />
              </View>
            ))}
            <SecondaryButton label={t("일정 더하기")} icon="add" onPress={() => setSteps((l) => [...l, { afterDays: String((l.length + 1) * 2), text: "" }])} />
          </View>
        ) : null}

        {err ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {err}
          </Text>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  two: { flexDirection: "row", gap: 10 },
  box: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 10 },
  stepRow: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
});
