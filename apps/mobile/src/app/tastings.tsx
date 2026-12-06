import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { t, type TastingInput, type TastingKind, type TastingNote } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel } from "@/lib/labels";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { uploadImage } from "@/lib/upload";
import { useAsync } from "@/lib/useAsync";
import { ALCOHOL_TASTING_KINDS, SCORE_KEYS, TASTING_KINDS, tastingKindLabel, tastingScoreLabel } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { ConfirmCard } from "@/ui/Confirm";
import { Cover } from "@/ui/Cover";
import { Field, NumField, num } from "@/ui/Field";
import { Screen, Section } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";
import { PhotoField, RatingPicker, ScoreStepper } from "@/ui/V4";

/** 시음 기록: 마신 술·먹은 발효 음식을 맛 점수로 남긴다(나만 봐요). 술 종류는 성인만. */
export default function Tastings() {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const kinds = TASTING_KINDS.filter((k) => adult || !ALCOHOL_TASTING_KINDS.includes(k));
  const [kind, setKind] = useState<TastingKind>();
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<TastingNote[]>([]);
  useEffect(() => setPage(0), [kind]);
  const res = useAsync(
    async () => {
      const r = await api.tastings.list({ kind, page });
      setItems((l) => (page === 0 ? r.items : [...l, ...r.items]));
      return r;
    },
    [kind, page, user?.id],
    !!user,
  );
  const stats = useAsync(() => api.tastings.stats(), [user?.id, res.data], !!user);
  const [edit, setEdit] = useState<TastingNote | "new" | null>(null);
  const reloadAll = () => (page === 0 ? res.reload() : setPage(0));

  if (!user) {
    return (
      <Screen back title={t("시음 기록")} headline={{ soft: t("맛을 숫자로 남기면"), strong: t("내 입맛이 보여요") }}>
        <EmptyState icon="wine-outline" title={t("로그인하면 시음 기록을 남길 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("시음 기록은 로그인하면 쓸 수 있어요."))} />} />
      </Screen>
    );
  }
  const shown = items.filter((tn) => adult || !ALCOHOL_TASTING_KINDS.includes(tn.kind));
  const s = stats.data;
  return (
    <Screen back title={t("시음 기록")} headline={{ soft: t("맛을 숫자로 남기면"), strong: t("내 입맛이 보여요") }} subtitle={t("기록은 나만 볼 수 있어요.")} onRefresh={reloadAll} refreshing={false} footer={<PrimaryButton label={t("새 기록")} onPress={() => setEdit("new")} />}>
      {s && s.total > 0 ? (
        <View style={[styles.card, glass(p)]}>
          <Text variant="bodyBold">{t("모두 {n}개", { n: s.total })}</Text>
          <Text variant="caption" color={p.muted}>
            {t("평균")} · {SCORE_KEYS.map((k) => `${tastingScoreLabel[k]} ${s.avgScores[k].toFixed(1)}`).join(" · ")}
          </Text>
          <View style={styles.wrap}>
            {s.byKind
              .filter((b) => adult || !ALCOHOL_TASTING_KINDS.includes(b.kind))
              .map((b) => (
                <Text key={b.kind} variant="caption">
                  {tastingKindLabel[b.kind]} {t("{n}개", { n: b.count })} · ★{b.avgRating.toFixed(1)}
                </Text>
              ))}
          </View>
          {s.topRated.length ? (
            <Text variant="caption" color={p.muted}>
              {t("가장 좋았던 것: {names}", { names: s.topRated.filter((tn) => adult || !ALCOHOL_TASTING_KINDS.includes(tn.kind)).slice(0, 3).map((tn) => tn.name).join(", ") })}
            </Text>
          ) : null}
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hscroll}>
        <Chip label={t("모두")} selected={!kind} onPress={() => setKind(undefined)} />
        {kinds.map((k) => (
          <Chip key={k} label={tastingKindLabel[k]} selected={kind === k} onPress={() => setKind(kind === k ? undefined : k)} />
        ))}
      </ScrollView>
      {res.loading && !items.length ? (
        <Skeleton height={90} />
      ) : res.error && !items.length ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : shown.length ? (
        <View style={{ gap: 10 }}>
          {shown.map((tn) => (
            <Pressable
              key={tn.id}
              onPress={() => setEdit(tn)}
              accessibilityRole="button"
              accessibilityLabel={t("{name}, {kind}, 별점 {rating}점. 눌러서 고치기", { name: tn.name, kind: tastingKindLabel[tn.kind], rating: tn.rating })}
              style={({ pressed }) => [styles.row, glass(p), { opacity: pressed ? 0.85 : 1 }]}
            >
              {tn.photoUrl ? <Cover uri={tn.photoUrl} style={styles.img} rounded={12} /> : null}
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyBold" numberOfLines={1}>
                  {tn.name}
                </Text>
                <Text variant="caption" color={p.muted} numberOfLines={1}>
                  {tastingKindLabel[tn.kind]}
                  {tn.maker ? ` · ${tn.maker}` : ""}
                  {tn.abv !== undefined ? ` · ${tn.abv}%` : ""} · {dayLabel(tn.tastedAt, false)}
                </Text>
                <Text variant="caption">{"★".repeat(tn.rating)}{"☆".repeat(5 - tn.rating)}</Text>
                <Text variant="caption" color={p.muted}>
                  {SCORE_KEYS.map((k) => `${tastingScoreLabel[k]} ${tn.scores[k]}`).join(" · ")}
                </Text>
              </View>
            </Pressable>
          ))}
          {res.data && items.length < res.data.total ? <SecondaryButton label={t("더 보기")} onPress={() => setPage((n) => n + 1)} /> : null}
        </View>
      ) : (
        <EmptyState icon="wine-outline" title={t("아직 기록이 없어요")} body={t("막걸리·김치·빵처럼 발효한 것을 맛보고 점수를 남겨 보세요.")} />
      )}
      {!adult ? (
        <Text variant="caption" color={p.muted}>
          {t("술 종류는 성인 확인을 한 사람만 기록할 수 있어요.")}
        </Text>
      ) : null}
      <Section title={t("이렇게 써요")}>
        <Text variant="caption" color={p.muted}>
          {t("단맛·신맛·무게감·탄산·향을 0~5로 매겨요. 마신 것과 만든 곳은 내가 적는 글이에요.")}
        </Text>
      </Section>
      <FormSheet note={edit} kinds={kinds} onClose={() => setEdit(null)} onSaved={reloadAll} />
    </Screen>
  );
}

const today = () => new Date().toISOString().slice(0, 10);
type Form = { name: string; kind: TastingKind; maker: string; abv: string; rating: number; scores: TastingNote["scores"]; notes: string; tastedAt: string };
const blank = (k: TastingKind): Form => ({ name: "", kind: k, maker: "", abv: "", rating: 4, scores: { sweet: 2, sour: 2, body: 2, fizz: 0, aroma: 2 }, notes: "", tastedAt: today() });

function FormSheet({ note, kinds, onClose, onSaved }: { note: TastingNote | "new" | null; kinds: TastingKind[]; onClose: () => void; onSaved: () => void }) {
  const p = usePalette();
  const [f, setF] = useState<Form>(blank(kinds[0] ?? "OTHER"));
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => {
    if (!note) return;
    setMsg(null);
    setPhoto(null);
    setConfirmDel(false);
    setF(
      note === "new"
        ? blank(kinds.includes("MAKGEOLLI") ? "MAKGEOLLI" : (kinds[0] ?? "OTHER"))
        : { name: note.name, kind: note.kind, maker: note.maker ?? "", abv: note.abv !== undefined ? String(note.abv) : "", rating: note.rating, scores: note.scores, notes: note.notes ?? "", tastedAt: note.tastedAt.slice(0, 10) },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note]);
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const alcohol = ALCOHOL_TASTING_KINDS.includes(f.kind);
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(f.tastedAt) && !Number.isNaN(Date.parse(f.tastedAt));
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const up = photo ? await uploadImage(photo, "TASTING") : null;
      const b: TastingInput = {
        name: f.name.trim(), kind: f.kind, maker: f.maker.trim() || undefined, abv: alcohol ? num(f.abv) : undefined, rating: f.rating,
        scores: f.scores, notes: f.notes.trim() || undefined, tastedAt: f.tastedAt,
        batchId: note && note !== "new" ? note.batchId : undefined, photoUploadId: up?.id,
      };
      if (note && note !== "new") await api.tastings.update(note.id, b);
      else await api.tastings.create(b);
      haptic.success();
      onSaved();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!note || note === "new") return;
    setBusy(true);
    try {
      await api.tastings.remove(note.id);
      onSaved();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
      setConfirmDel(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={!!note} onClose={onClose}>
      {confirmDel ? (
        <ConfirmCard title={t("이 기록을 지울까요?")} points={[t("사진과 점수도 함께 지워져요."), t("되돌릴 수 없어요.")]} confirmLabel={t("지우기")} busy={busy} onConfirm={remove} onCancel={() => setConfirmDel(false)} />
      ) : (
        <>
          <Text variant="h2">{note === "new" ? t("새 시음 기록") : t("기록 고치기")}</Text>
          <ScrollView style={{ maxHeight: 480 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            <Field label={t("무엇을 맛봤나요?")} value={f.name} onChangeText={(v) => set({ name: v })} placeholder={t("예: 우리 집 삼양주")} maxLength={60} />
            <View style={styles.wrap}>
              {kinds.map((k) => (
                <Chip key={k} label={tastingKindLabel[k]} selected={f.kind === k} onPress={() => set({ kind: k })} />
              ))}
            </View>
            <Field label={t("만든 곳 (안 써도 돼요)")} value={f.maker} onChangeText={(v) => set({ maker: v })} placeholder={t("직접 빚었으면 비워 둬요")} maxLength={60} />
            {alcohol ? <NumField label={t("도수 % (안 써도 돼요)")} value={f.abv} onChange={(v) => set({ abv: v })} /> : null}
            <RatingPicker value={f.rating} onChange={(n) => set({ rating: n })} label={t("전체 별점")} />
            {SCORE_KEYS.map((k) => (
              <ScoreStepper key={k} label={tastingScoreLabel[k]} value={f.scores[k]} onChange={(n) => set({ scores: { ...f.scores, [k]: n } })} />
            ))}
            <Field label={t("맛본 날")} value={f.tastedAt} onChangeText={(v) => set({ tastedAt: v.replace(/[^0-9-]/g, "") })} keyboardType="numbers-and-punctuation" maxLength={10} hint={dateOk ? undefined : t("날짜를 2026-12-06처럼 적어 주세요.")} />
            <Field label={t("메모 (안 써도 돼요)")} value={f.notes} onChangeText={(v) => set({ notes: v })} multiline maxLength={1000} style={{ minHeight: 90 }} />
            <PhotoField uri={photo} onChange={setPhoto} label={note && note !== "new" && note.photoUrl ? t("사진 바꾸기 (안 넣으면 그대로)") : t("사진 (안 넣어도 돼요, 나만 봐요)")} />
            {msg ? (
              <Text variant="body" accessibilityRole="alert">
                {msg}
              </Text>
            ) : null}
            {note && note !== "new" ? <TextButton label={t("이 기록 지우기")} color={p.text} onPress={() => setConfirmDel(true)} /> : null}
          </ScrollView>
          <PrimaryButton label={t("저장")} onPress={save} loading={busy} disabled={!f.name.trim() || !dateOk} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 6 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hscroll: { gap: 8, paddingRight: 8 },
  row: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 12, alignItems: "center", minHeight: size.buttonH },
  img: { width: 64, height: 64 },
});
