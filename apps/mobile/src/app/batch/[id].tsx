import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { batchTempWarning, batchTrendText, starterFeed, type AiFermentHelpResult, type FermentBatch, t, tk, localized } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { batchEmoji, batchKindLabel, dateTimeLabel, dayLabel, GRAVITY_KINDS } from "@/lib/labels";
import { pickMedia } from "@/lib/media";
import { syncBatchNotifications } from "@/lib/notifications";
import { DeviceCard, ShareCard, StyleCard } from "@/features/BatchV4";
import { uploadImage } from "@/lib/upload";
import { useAsync } from "@/lib/useAsync";
import { IconButton, PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Checklist } from "@/ui/Checklist";
import { Chip } from "@/ui/Chip";
import { Field, NumField, num } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { color, ember, glass, radius, size, usePalette } from "@/ui/theme";

const resync = () => api.batches.list().then((l) => syncBatchNotifications(l)).catch(() => undefined);

/** 발효 병 상세: 통계 카드 · 그래프 · 일정 체크 · 기록(온도·비중·pH·사진) · 스타터 먹이 · AI 상태 묻기 · 끝내기. */
export default function BatchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const res = useAsync(() => api.batches.get(Number(id)), [id]);
  const [b, setB] = useState<FermentBatch | null>(null);
  const [sheet, setSheet] = useState<"log" | "feed" | "ai" | "finish" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [stepBusy, setStepBusy] = useState<number | null>(null);
  useEffect(() => setB(res.data ?? null), [res.data]);

  if (!b) {
    return <Screen back title={t("발효 병")}>{res.loading ? <Skeleton height={260} /> : <ErrorState error={res.error} onRetry={res.reload} />}</Screen>;
  }
  const update = (nb: FermentBatch) => {
    setB(nb);
    void resync();
  };
  const active = b.status === "ACTIVE";
  const starter = b.kind === "SOURDOUGH_STARTER";
  const gravity = GRAVITY_KINDS.includes(b.kind);
  const firstOpen = b.timeline.findIndex((x) => !x.done);

  const stepDone = async (i: number) => {
    setStepBusy(i);
    setMsg(null);
    try {
      update(await api.batches.stepDone(b.id, i));
      haptic.success();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setStepBusy(null);
    }
  };

  return (
    <Screen
      back
      title={t("발효 병")}
      headline={{ soft: `${batchKindLabel[b.kind]} · ${t("{n}일째", { n: b.day })}${active ? "" : ` · ${t("끝냄")}`}`, strong: `${batchEmoji(b.kind)} ${b.name}` }}
      refreshing={false}
      onRefresh={res.reload}
      footer={active ? <PrimaryButton label={starter ? t("먹이 줬어요") : t("오늘 기록 남기기")} onPress={() => setSheet(starter ? "feed" : "log")} /> : undefined}
    >
      {starter && active ? (
        <View style={[styles.card, glass(p)]}>
          <Text variant="bodyBold">{t("다음 먹이")}</Text>
          <Text variant="h2">{b.nextFeedAt ? dateTimeLabel(b.nextFeedAt) : t("먹이를 주면 다음 시간을 알려 드려요")}</Text>
          <Text variant="caption" color={p.muted}>
            {b.feedEveryHours ? `${t("{n}시간마다", { n: b.feedEveryHours })} · ` : ""}{t("알림으로 알려 드려요")}
          </Text>
          <SecondaryButton label={t("온도·메모 기록")} icon="create-outline" onPress={() => setSheet("log")} />
        </View>
      ) : null}

      <StatsCard b={b} gravity={gravity} />
      {b.logs.some((l) => l.gravity !== undefined || l.tempC !== undefined || l.ph !== undefined) ? <TrendChart b={b} /> : null}
      <StyleCard b={b} onChange={update} />
      {!starter && b.kind !== "BREAD" ? <DeviceCard b={b} onChange={(connected) => setB({ ...b, deviceConnected: connected })} /> : null}

      <View style={[styles.card, glass(p)]}>
        <View style={styles.rowBetween}>
          <Text variant="bodyBold">{t("상태가 걱정되나요?")}</Text>
          <Ionicons name="sparkles-outline" size={20} color={p.muted} />
        </View>
        <Text variant="caption" color={p.muted}>
          {t("냄새·색·거품을 말해 주면(사진도 좋아요) 괜찮은지 봐 드려요.")}
        </Text>
        <SecondaryButton label={t("발효 상태 물어보기")} icon="help-circle-outline" onPress={() => setSheet("ai")} />
      </View>

      {b.timeline.length ? (
        <View style={[styles.card, glass(p)]}>
          <Text variant="bodyBold">{t("일정")}</Text>
          <Checklist
            items={b.timeline.map((tl, i) => ({
              key: `${tl.at}-${i}`,
              title: tl.text,
              sub: dayLabel(tl.at),
              state: tl.done ? "done" : i === firstOpen ? "current" : "upcoming",
              right:
                !tl.done && active ? (
                  <Pressable onPress={() => stepDone(i)} disabled={stepBusy !== null} accessibilityRole="button" accessibilityLabel={t("{text} 끝냈어요", { text: tl.text })} style={[styles.doneBtn, glass(p)]}>
                    <Text variant="caption">{stepBusy === i ? "…" : t("끝냈어요")}</Text>
                  </Pressable>
                ) : undefined,
            }))}
          />
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text variant="h2">{t("기록")}</Text>
        {b.logs.length ? (
          [...b.logs]
            .sort((x, y) => y.at.localeCompare(x.at))
            .map((l, i) => (
              <View key={`${l.at}-${i}`} style={[styles.log, glass(p)]}>
                {l.photoUrl ? <Image source={{ uri: l.photoUrl }} style={styles.logImg} contentFit="cover" accessibilityLabel={t("기록 사진")} /> : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="caption" color={p.muted}>
                    {dateTimeLabel(l.at)}
                    {l.kind === "FEED" ? ` · ${t("먹이")}` : ""}
                  </Text>
                  <Text variant="body">
                    {[l.tempC !== undefined ? `${l.tempC}℃` : "", l.gravity !== undefined ? t("비중 {v}", { v: l.gravity.toFixed(3) }) : "", l.ph !== undefined ? `pH ${l.ph}` : ""].filter(Boolean).join(" · ") || (l.kind === "FEED" ? t("먹이 줬어요") : t("메모"))}
                  </Text>
                  {l.note ? (
                    <Text variant="caption" color={p.muted}>
                      {l.note}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))
        ) : (
          <Text variant="body" color={p.muted}>
            {t("아직 기록이 없어요. 온도나 냄새를 적어 두면 흐름을 볼 수 있어요.")}
          </Text>
        )}
      </View>

      <ShareCard b={b} />
      {active ? (
        <TextButton label={t("다 됐어요 · 이 병 끝내기")} onPress={() => setSheet("finish")} />
      ) : b.rating ? (
        <Text variant="body" color={p.muted}>
          {t("끝낸 병이에요")} · {"★".repeat(b.rating)}
          {b.finishNote ? ` · ${b.finishNote}` : ""}
        </Text>
      ) : null}
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}

      <LogSheet visible={sheet === "log"} b={b} gravity={gravity} onClose={() => setSheet(null)} onDone={update} />
      <FeedSheet visible={sheet === "feed"} b={b} onClose={() => setSheet(null)} onDone={update} />
      <AiSheet visible={sheet === "ai"} b={b} onClose={() => setSheet(null)} />
      <FinishSheet visible={sheet === "finish"} b={b} onClose={() => setSheet(null)} onDone={update} />
    </Screen>
  );
}

function StatsCard({ b, gravity }: { b: FermentBatch; gravity: boolean }) {
  const p = usePalette();
  const s = b.stats;
  if (!s) return null;
  const cells: [string, string][] = [];
  if (gravity && s.abvEstimate !== undefined) cells.push([t("도수(추정)"), `${s.abvEstimate}%`]);
  if (gravity && s.attenuationPct !== undefined) cells.push([t("발효도"), `${Math.round(s.attenuationPct)}%`]);
  if (s.lastTempC !== undefined) cells.push([t("최근 온도"), `${s.lastTempC}℃`]);
  if (gravity && b.og) cells.push([t("처음 비중"), b.og.toFixed(3)]);
  return (
    <View style={[styles.card, glass(p)]} accessibilityLabel={t("발효 흐름: {text}", { text: batchTrendText(s) })}>
      <Text variant="bodyBold">{t("지금 흐름")}</Text>
      <Text variant="body">{batchTrendText(s)}</Text>
      {cells.length ? (
        <View style={styles.cells}>
          {cells.map(([k, v]) => (
            <View key={k} style={styles.cell}>
              <Text variant="h2">{v}</Text>
              <Text variant="caption" color={p.muted}>
                {k}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {s.sugarBreakReached ? (
        <Text variant="caption" color={p.muted}>
          {t("당이 1/3쯤 분해됐어요 — 영양제를 나눠 넣는다면 마지막 넣을 때예요.")}
        </Text>
      ) : null}
      {s.tempWarning ? (
        <View style={styles.warnRow}>
          <Ionicons name="thermometer-outline" size={18} color={p.text} />
          <Text variant="caption" style={{ flex: 1 }}>
            {batchTempWarning(s, b.kind)}
          </Text>
        </View>
      ) : null}
      {gravity ? (
        <Text variant="caption" color={p.muted}>
          {t("도수·발효도는 비중으로 계산한 추정이에요.")}
        </Text>
      ) : null}
    </View>
  );
}

type Metric = "gravity" | "tempC" | "ph";
const METRIC_LABEL: Record<Metric, string> = localized({ gravity: "비중", tempC: "온도", ph: "pH" });

/** 간단한 막대 그래프(View로 그림). 최근 12개 기록. */
function TrendChart({ b }: { b: FermentBatch }) {
  const p = usePalette();
  const available = (["gravity", "tempC", "ph"] as Metric[]).filter((m) => b.logs.some((l) => l[m] !== undefined));
  const [m, setM] = useState<Metric>(available[0] ?? "tempC");
  const pts = useMemo(
    () =>
      [...b.logs]
        .filter((l) => l[m] !== undefined)
        .sort((x, y) => x.at.localeCompare(y.at))
        .slice(-12)
        .map((l) => ({ at: l.at, v: l[m] as number })),
    [b.logs, m],
  );
  if (!pts.length) return null;
  const min = Math.min(...pts.map((x) => x.v));
  const max = Math.max(...pts.map((x) => x.v));
  const span = max - min || 1;
  const fmt = (v: number) => (m === "gravity" ? v.toFixed(3) : String(Math.round(v * 10) / 10));
  return (
    <View style={[styles.card, glass(p)]}>
      <View style={styles.rowBetween}>
        <Text variant="bodyBold">{t("그래프")}</Text>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {available.map((x) => (
            <Chip key={x} label={METRIC_LABEL[x]} selected={m === x} onPress={() => setM(x)} />
          ))}
        </View>
      </View>
      <View style={styles.chart} accessibilityLabel={t("{metric} 기록 {n}개, 처음 {first}, 마지막 {last}", { metric: METRIC_LABEL[m], n: pts.length, first: fmt(pts[0].v), last: fmt(pts[pts.length - 1].v) })}>
        {pts.map((x, i) => (
          <View key={`${x.at}-${i}`} style={styles.barCol}>
            <Text variant="caption" color={p.muted} style={styles.barVal} numberOfLines={1}>
              {i === pts.length - 1 || i === 0 ? fmt(x.v) : ""}
            </Text>
            <View style={[styles.bar, { height: 16 + ((x.v - min) / span) * 96, backgroundColor: i === pts.length - 1 ? p.olive : p.surface }]} />
          </View>
        ))}
      </View>
      <View style={styles.rowBetween}>
        <Text variant="caption" color={p.muted}>
          {dayLabel(pts[0].at, false)}
        </Text>
        <Text variant="caption" color={p.muted}>
          {dayLabel(pts[pts.length - 1].at, false)}
        </Text>
      </View>
    </View>
  );
}

function PhotoPicker({ uri, onPick, onClear }: { uri: string | null; onPick: (u: string) => void; onClear: () => void }) {
  const p = usePalette();
  if (uri) {
    return (
      <View>
        <Image source={{ uri }} style={[styles.preview, { backgroundColor: p.surface }]} contentFit="cover" accessibilityLabel={t("고른 사진")} />
        <View style={{ position: "absolute", top: 6, right: 6 }}>
          <IconButton icon="close" label={t("사진 빼기")} onPress={onClear} bg="rgba(0,0,0,0.5)" fg="#fff" />
        </View>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <SecondaryButton label={t("사진 찍기")} icon="camera-outline" onPress={async () => { const m = await pickMedia({ camera: true }); if (m) onPick(m.uri); }} style={{ flex: 1 }} />
      <SecondaryButton label={t("사진첩")} icon="images-outline" onPress={async () => { const m = await pickMedia(); if (m) onPick(m.uri); }} style={{ flex: 1 }} />
    </View>
  );
}

function LogSheet({ visible, b, gravity, onClose, onDone }: { visible: boolean; b: FermentBatch; gravity: boolean; onClose: () => void; onDone: (b: FermentBatch) => void }) {
  const p = usePalette();
  const [temp, setTemp] = useState("");
  const [grav, setGrav] = useState("");
  const [ph, setPh] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setTemp("");
      setGrav("");
      setPh("");
      setNote("");
      setPhoto(null);
      setMsg(null);
    }
  }, [visible]);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const photoUploadId = photo ? (await uploadImage(photo, "BATCH_PHOTO")).id : undefined;
      onDone(await api.batches.logV3(b.id, { tempC: num(temp), gravity: num(grav), ph: num(ph), note: note.trim() || undefined, photoUploadId }));
      haptic.success();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const empty = !temp && !grav && !ph && !note.trim() && !photo;
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t("오늘 기록")}</Text>
      <ScrollView style={{ maxHeight: 440 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <NumField label={t("온도(℃)")} value={temp} onChange={setTemp} placeholder="24" />
          </View>
          <View style={{ flex: 1 }}>
            <NumField label="pH" value={ph} onChange={setPh} placeholder="4.2" />
          </View>
        </View>
        {gravity ? <NumField label={t("비중")} value={grav} onChange={setGrav} placeholder="1.030" /> : null}
        <Field label={t("메모")} value={note} onChangeText={setNote} placeholder={t("예: 보글보글 소리가 나요")} maxLength={300} />
        <PhotoPicker uri={photo} onPick={setPhoto} onClear={() => setPhoto(null)} />
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
      <PrimaryButton label={t("기록하기")} onPress={save} disabled={empty} loading={busy} />
    </Sheet>
  );
}

function FeedSheet({ visible, b, onClose, onDone }: { visible: boolean; b: FermentBatch; onClose: () => void; onDone: (b: FermentBatch) => void }) {
  const p = usePalette();
  const [keep, setKeep] = useState("50");
  const [ratio, setRatio] = useState<[number, number, number]>([1, 1, 1]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const plan = starterFeed(num(keep) ?? 50, ratio);
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      onDone(await api.batches.feed(b.id, { flourG: plan.flourG, waterG: plan.waterG, note: note.trim() || undefined }));
      haptic.success();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const RATIOS: [number, number, number][] = [[1, 1, 1], [1, 2, 2], [1, 5, 5]];
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t("스타터 먹이")}</Text>
      <NumField label={t("남길 스타터(g)")} value={keep} onChange={setKeep} decimal={false} />
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {RATIOS.map((r) => (
          <Chip key={r.join(":")} label={r.join(" : ")} selected={ratio.join() === r.join()} onPress={() => setRatio(r)} />
        ))}
      </View>
      <ResultCard title={t("가루 {flour}g · 물 {water}g", { flour: plan.flourG, water: plan.waterG })} summary={t("스타터 {starter}g에 넣어요 (스타터:가루:물 = {ratio})", { starter: plan.starterG, ratio: ratio.join(":") })} />
      <Field label={t("메모 (안 써도 돼요)")} value={note} onChangeText={setNote} maxLength={200} />
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <PrimaryButton label={t("먹이 줬어요")} onPress={save} loading={busy} />
    </Sheet>
  );
}

const SEVERITY: Record<AiFermentHelpResult["severity"], { title: string; icon: keyof typeof Ionicons.glyphMap }> = {
  OK: { title: tk("괜찮아 보여요"), icon: "checkmark-circle-outline" },
  WATCH: { title: tk("지켜봐요"), icon: "eye-outline" },
  DISCARD: { title: tk("버리는 게 안전해요"), icon: "warning-outline" },
};

function AiSheet({ visible, b, onClose }: { visible: boolean; b: FermentBatch; onClose: () => void }) {
  const p = usePalette();
  const [symptom, setSymptom] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [res, setRes] = useState<AiFermentHelpResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setRes(null);
      setMsg(null);
    }
  }, [visible]);
  const ask = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const photoUploadId = photo ? (await uploadImage(photo, "BATCH_PHOTO")).id : undefined;
      setRes(await api.ai.fermentHelp({ batchId: b.id, symptom: symptom.trim(), photoUploadId }));
      haptic.tap();
    } catch (e) {
      if (errorKind(e) === "limit") {
        onClose();
        router.push({ pathname: "/paywall", params: { reason: "ai" } });
        return;
      }
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const QUICK = [tk("시큼한 냄새가 나요"), tk("표면에 하얀 막이 생겼어요"), tk("거품이 멈췄어요"), tk("색이 이상해요")];
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t("발효 상태 물어보기")}</Text>
      <ScrollView style={{ maxHeight: 480 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
        {res ? (
          <SeverityCard res={res} />
        ) : (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {QUICK.map((q) => (
                <Chip key={q} label={t(q)} selected={symptom === t(q)} onPress={() => setSymptom(t(q))} />
              ))}
            </View>
            <Field label={t("어떤가요?")} value={symptom} onChangeText={setSymptom} placeholder={t("냄새·색·거품·맛을 적어요")} multiline maxLength={500} style={{ minHeight: 90 }} />
            <PhotoPicker uri={photo} onPick={setPhoto} onClear={() => setPhoto(null)} />
          </>
        )}
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
      {res ? <PrimaryButton label={t("닫기")} accent={false} onPress={onClose} /> : <PrimaryButton label={t("물어보기")} onPress={ask} disabled={symptom.trim().length < 2} loading={busy} />}
    </Sheet>
  );
}

function SeverityCard({ res }: { res: AiFermentHelpResult }) {
  const p = usePalette();
  const s = SEVERITY[res.severity];
  const danger = res.severity === "DISCARD";
  return (
    <View style={{ gap: 10 }}>
      {danger ? (
        // 안전 안내: 토마토색은 여기처럼 '버리기' 같은 안전 상황에만
        <View style={styles.danger} accessibilityRole="alert">
          <View style={styles.dangerDot} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="bodyBold" color={p.dark ? color.cookWarn : color.tomato}>
              {t(s.title)}
            </Text>
            <Text variant="body">{t("곰팡이가 의심되면 맛보지 말고 통째로 버려요. 병은 깨끗이 씻고 소독해요.")}</Text>
          </View>
        </View>
      ) : null}
      <ResultCard icon={s.icon} title={danger ? t("왜 그런가요") : t(s.title)} summary={res.answer}>
        {res.checks.length ? (
          <View style={{ gap: 4 }}>
            <Text variant="caption" color={p.muted}>
              {t("확인해 볼 것")}
            </Text>
            {res.checks.map((c) => (
              <Text key={c} variant="body">
                · {c}
              </Text>
            ))}
          </View>
        ) : null}
      </ResultCard>
      <Text variant="caption" color={p.muted}>
        {res.disclaimer}
      </Text>
      <Text variant="caption" color={p.muted}>
        {res.engine === "AI" ? t("AI 답변") : t("기본 규칙 답변")} · {t("오늘 {n}번 더 물어볼 수 있어요", { n: res.remaining })}
      </Text>
    </View>
  );
}

function FinishSheet({ visible, b, onClose, onDone }: { visible: boolean; b: FermentBatch; onClose: () => void; onDone: (b: FermentBatch) => void }) {
  const p = usePalette();
  const [rating, setRating] = useState<number>();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const finish = async () => {
    setBusy(true);
    setMsg(null);
    try {
      onDone(await api.batches.finishV3(b.id, { rating, note: note.trim() || undefined }));
      haptic.success();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t("이 병을 끝낼까요?")}</Text>
      <Text variant="body" color={p.muted}>
        {t("남은 알림이 꺼지고, 기록은 그대로 남아요. 끝낸 병은 다시 시작할 수 없어요.")}
      </Text>
      <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={t("얼마나 잘 됐나요")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(n)} accessibilityRole="radio" accessibilityState={{ checked: rating === n }} accessibilityLabel={t("별 {n}개", { n })} style={styles.star}>
            <Ionicons name={rating && n <= rating ? "star" : "star-outline"} size={32} color={rating && n <= rating ? ember.star : p.muted} />
          </Pressable>
        ))}
      </View>
      <Field label={t("한 줄 메모 (안 써도 돼요)")} value={note} onChangeText={setNote} maxLength={300} />
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <PrimaryButton label={t("끝내기")} onPress={finish} loading={busy} />
      <View style={{ alignItems: "center" }}>
        <TextButton label={t("취소")} onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cells: { flexDirection: "row", flexWrap: "wrap", rowGap: 8 },
  cell: { width: "50%", gap: 0 },
  warnRow: { flexDirection: "row", gap: 6, alignItems: "center" },
  chart: { flexDirection: "row", alignItems: "flex-end", gap: 4, height: 140, paddingTop: 8 },
  barCol: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 2 },
  barVal: { fontSize: 12, lineHeight: 16, minWidth: 40, textAlign: "center" },
  bar: { width: "80%", borderRadius: 6 },
  doneBtn: { minHeight: size.touchMin, minWidth: 72, borderWidth: 1, borderRadius: radius.chip, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  log: { flexDirection: "row", gap: 10, borderWidth: 1, borderRadius: radius.small, padding: 10 },
  logImg: { width: 56, height: 56, borderRadius: 10 },
  two: { flexDirection: "row", gap: 10 },
  preview: { width: "100%", aspectRatio: 1.6, borderRadius: radius.small },
  danger: { flexDirection: "row", gap: 10, borderLeftWidth: 4, borderLeftColor: color.tomato, borderRadius: radius.small, padding: 12, backgroundColor: "rgba(228,87,46,0.08)" },
  dangerDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.tomato, marginTop: 7 },
  stars: { flexDirection: "row", justifyContent: "space-between" },
  star: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
});
