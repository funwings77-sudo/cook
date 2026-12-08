import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { FERMENT_STYLES, t, type BrewRecipe, type DeviceToken, type FermentBatch } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dateTimeLabel } from "@/lib/labels";
import { requireLogin, useIsAdult } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { ALCOHOL_BATCH_KINDS, styleCheckLabel } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { ConfirmCard, ConfirmSheet } from "@/ui/Confirm";
import { Field, NumField, num } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { StatusPill } from "@/ui/V4";

const range3 = (r: [number, number]) => `${r[0].toFixed(3)}–${r[1].toFixed(3)}`;

/** 스타일 고르기 + 내 기록이 범위 안인지(솥담 자체 기준). */
export function StyleCard({ b, onChange }: { b: FermentBatch; onChange: (b: FermentBatch) => void }) {
  const p = usePalette();
  const adult = useIsAdult();
  const q = useAsync(() => api.styles.list(b.kind), [b.kind]);
  const list = (q.data ?? FERMENT_STYLES.filter((s) => s.kind === b.kind)).filter((s) => adult || !ALCOHOL_BATCH_KINDS.includes(s.kind));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const cur = list.find((s) => s.code === b.style) ?? FERMENT_STYLES.find((s) => s.code === b.style);
  if (!list.length && !cur) return null;
  const pick = async (code: string | null) => {
    setBusy(true);
    setMsg(null);
    try {
      onChange(await api.batches.setStyle(b.id, code));
      haptic.tap();
      setOpen(false);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const checks = b.styleCheck ?? {};
  const rows: { k: "og" | "fg" | "abv"; label: string; range: string }[] = cur
    ? [
        { k: "og", label: t("처음 비중"), range: cur.og[1] === 0 ? "—" : range3(cur.og) },
        { k: "fg", label: t("마지막 비중"), range: cur.fg[1] === 0 ? "—" : range3(cur.fg) },
        { k: "abv", label: t("도수"), range: cur.abv[1] === 0 ? "—" : `${cur.abv[0]}–${cur.abv[1]}%` },
      ]
    : [];
  return (
    <View style={[styles.card, glass(p)]}>
      <View style={styles.rowBetween}>
        <Text variant="bodyBold">{t("스타일")}</Text>
        <Text variant="caption" color={p.muted}>
          {t("솥담 자체 기준")}
        </Text>
      </View>
      {cur ? (
        <>
          <Text variant="h2">{t(cur.name)}</Text>
          <Text variant="caption" color={p.muted}>
            {t(cur.description)}
          </Text>
          {rows.map((r) => {
            const c = checks[r.k];
            return (
              <View key={r.k} style={styles.kv}>
                <Text variant="body" style={{ flex: 1 }}>
                  {r.label}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {r.range}
                </Text>
                {c ? <StatusPill label={styleCheckLabel[c]} tone={c === "IN" ? "ok" : "plain"} /> : null}
              </View>
            );
          })}
          {checks.abv ? (
            <Text variant="caption" color={p.muted}>
              {t("도수 비교는 비중으로 셈한 추정이에요.")}
            </Text>
          ) : null}
        </>
      ) : (
        <Text variant="caption" color={p.muted}>
          {t("스타일을 고르면 내 비중·도수 기록이 범위 안인지 알려 드려요.")}
        </Text>
      )}
      <SecondaryButton label={cur ? t("스타일 바꾸기") : t("스타일 고르기")} icon="color-palette-outline" onPress={() => setOpen(true)} disabled={b.status !== "ACTIVE" && !cur} />
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <Text variant="h2">{t("스타일 고르기")}</Text>
        <Text variant="caption" color={p.muted}>
          {t("솥담이 직접 정리한 대략의 범위예요. 어떤 심사 기관·단체의 기준도 아니에요.")}
        </Text>
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
          <View style={styles.wrap}>
            {list.map((s) => (
              <Chip key={s.code} label={t(s.name)} selected={b.style === s.code} onPress={() => pick(s.code)} />
            ))}
          </View>
        </ScrollView>
        {b.style ? <TextButton label={t("스타일 빼기")} onPress={() => pick(null)} /> : null}
        {busy ? <Text variant="caption">{t("저장하는 중…")}</Text> : null}
        {msg ? (
          <Text variant="body" accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </Sheet>
    </View>
  );
}

/** 측정 기기 연결: 토큰은 만들 때 한 번만 보여 준다(복사 대신 길게 눌러 선택). */
export function DeviceCard({ b, onChange }: { b: FermentBatch; onChange: (connected: boolean) => void }) {
  const p = usePalette();
  const q = useAsync(() => api.batches.getDeviceToken(b.id), [b.id]);
  const [fresh, setFresh] = useState<DeviceToken | null>(null);
  const [gone, setGone] = useState(false);
  const [confirm, setConfirm] = useState<"revoke" | "renew" | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const tok = fresh ?? (gone ? null : q.data ?? null);
  const create = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const tok = await api.batches.deviceToken(b.id);
      setFresh(tok);
      setGone(false);
      setConfirm(null);
      onChange(true);
      haptic.success();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.batches.revokeDeviceToken(b.id);
      setFresh(null);
      setGone(true);
      setConfirm(null);
      onChange(false);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[styles.card, glass(p)]}>
      <Text variant="bodyBold">{t("측정 기기 연결")}</Text>
      <Text variant="caption" color={p.muted}>
        {t("비중계·온도계 같은 기기가 이 주소로 측정값을 보내면 기록에 자동으로 쌓여요(1분에 1번까지).")}
      </Text>
      {q.loading && !tok ? (
        <Text variant="caption" color={p.muted}>
          {t("불러오는 중…")}
        </Text>
      ) : !tok ? (
        <SecondaryButton label={busy ? t("만드는 중…") : t("기기 연결 토큰 만들기")} icon="hardware-chip-outline" onPress={create} disabled={busy || b.status !== "ACTIVE"} />
      ) : (
        <View style={{ gap: 8 }}>
          <Text variant="caption" color={p.muted}>
            {t("보낼 주소 (길게 눌러 복사)")}
          </Text>
          <Text variant="body" selectable style={[styles.code, { backgroundColor: p.surface }]}>
            {tok.endpoint}
          </Text>
          {fresh ? (
            <>
              <Text variant="caption" color={p.muted}>
                {t("토큰 — 지금 한 번만 보여요 (길게 눌러 복사)")}
              </Text>
              <Text variant="bodyBold" selectable style={[styles.code, { backgroundColor: p.surface }]}>
                {fresh.token}
              </Text>
              <Text variant="caption" color={p.muted}>
                {t("기기 설정에 넣어 두세요. 잃어버리면 새로 만들면 돼요.")}
              </Text>
            </>
          ) : (
            <Text variant="body">{t("연결돼 있어요 · {date}에 만듦", { date: dateTimeLabel(tok.createdAt) })}</Text>
          )}
          <Text variant="caption" color={p.muted}>
            {tok.lastReadingAt ? t("마지막 측정값 · {date}", { date: dateTimeLabel(tok.lastReadingAt) }) : t("아직 받은 측정값이 없어요.")}
          </Text>
          <Text variant="caption" selectable color={p.muted} style={[styles.code, { backgroundColor: p.surface }]}>
            {`POST ${tok.endpoint}\n{ "token": "…", "gravity": 1.012, "tempC": 21.5, "ph": 4.1 }`}
          </Text>
          <View style={styles.row}>
            <SecondaryButton label={t("새 토큰")} icon="refresh" onPress={() => setConfirm("renew")} style={{ flex: 1 }} />
            <SecondaryButton label={t("연결 끊기")} icon="close-circle-outline" onPress={() => setConfirm("revoke")} style={{ flex: 1 }} />
          </View>
        </View>
      )}
      {msg ? (
        <Text variant="body" accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <ConfirmSheet
        visible={!!confirm}
        title={confirm === "revoke" ? t("기기 연결을 끊을까요?") : t("토큰을 새로 만들까요?")}
        points={
          confirm === "revoke"
            ? [t("지금 토큰은 더 쓸 수 없어요."), t("기기가 보내는 값은 기록되지 않아요."), t("지금까지 쌓인 기록은 그대로 있어요.")]
            : [t("지금 토큰은 더 쓸 수 없어요."), t("새 토큰을 한 번만 보여 드려요. 기기 설정을 바꿔 주세요.")]
        }
        confirmLabel={confirm === "revoke" ? t("연결 끊기") : t("새로 만들기")}
        busy={busy}
        onConfirm={confirm === "revoke" ? revoke : create}
        onCancel={() => setConfirm(null)}
      />
    </View>
  );
}

/** 레시피로 공유: 재료·일정을 공개(사진·메모는 공개 안 함). 술은 성인만. */
export function ShareCard({ b }: { b: FermentBatch }) {
  const p = usePalette();
  const adult = useIsAdult();
  const alcohol = ALCOHOL_BATCH_KINDS.includes(b.kind);
  const blocked = alcohol && !adult;
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState(b.name);
  const [summary, setSummary] = useState("");
  const [volume, setVolume] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState<BrewRecipe | null>(null);
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      setDone(await api.batches.share(b.id, { name: name.trim(), summary: summary.trim(), volumeL: num(volume), style: b.style }));
      haptic.success();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };
  return (
    <View style={[styles.card, glass(p)]}>
      <Text variant="bodyBold">{t("레시피로 공유")}</Text>
      <Text variant="caption" color={p.muted}>
        {t("재료와 일정을 다른 사람이 복사해 쓸 수 있게 공개해요. 내 기록 사진·메모는 공개되지 않아요.")}
      </Text>
      {blocked ? (
        <>
          <Text variant="body">{t("술 레시피는 성인 확인을 한 사람만 공유할 수 있어요.")}</Text>
          <SecondaryButton label={t("성인 확인하기")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")} />
        </>
      ) : (
        <SecondaryButton label={t("레시피로 공유하기")} icon="share-outline" onPress={() => setOpen(true)} />
      )}
      <Sheet visible={open} onClose={() => (setOpen(false), setDone(null), setConfirm(false))}>
        {done ? (
          <>
            <ResultCard icon="library-outline" title={t("공유했어요")} summary={t("'{name}'이(가) 양조 레시피에 올라갔어요.", { name: done.name })} />
            <SecondaryButton
              label={t("올라간 레시피 보기")}
              onPress={() => {
                setOpen(false);
                router.push({ pathname: "/brew-recipes/[id]", params: { id: String(done.id) } });
              }}
            />
          </>
        ) : confirm ? (
          <ConfirmCard
            title={t("공개할까요?")}
            points={[t("'{name}' · 재료와 일정만 공개해요.", { name: name.trim() }), alcohol ? t("술 레시피는 성인 확인을 한 사람에게만 보여요.") : t("누구나 볼 수 있어요."), t("내 레시피에서 언제든 내릴 수 있어요.")]}
            confirmLabel={t("공개하기")}
            busy={busy}
            note={msg}
            onConfirm={send}
            onCancel={() => setConfirm(false)}
          />
        ) : (
          <>
            <Text variant="h2">{t("레시피로 공유")}</Text>
            <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <Field label={t("이름")} value={name} onChangeText={setName} maxLength={60} />
              <Field label={t("한 줄 소개")} hint={t("어떤 맛인지, 무엇이 좋았는지")} value={summary} onChangeText={setSummary} multiline maxLength={300} style={{ minHeight: 90 }} />
              <NumField label={t("양(L, 안 써도 돼요)")} value={volume} onChange={setVolume} />
              {msg ? (
                <Text variant="body" accessibilityRole="alert">
                  {msg}
                </Text>
              ) : null}
            </ScrollView>
            <PrimaryButton label={t("다음")} onPress={() => setConfirm(true)} disabled={!name.trim() || !summary.trim()} />
          </>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  row: { flexDirection: "row", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kv: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  code: { borderRadius: radius.small, padding: 10 },
});
