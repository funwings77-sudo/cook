import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { levelLabel, won, type ClassLesson, type ClassLessons, t, localized } from "@sotdam/shared";
import { api, errorCode, errorFields, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { pickMedia } from "@/lib/media";
import { minutesLabel } from "@/lib/recipes";
import { refreshUser, requireLogin, useUser } from "@/lib/session";
import { uploadImage } from "@/lib/upload";
import { useAsync } from "@/lib/useAsync";
import { UnlockSheet } from "@/features/UnlockSheet";
import { IconButton, PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { FadeIn } from "@/ui/FadeIn";
import { Field } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { Headline } from "@/ui/V5";
import { glass, radius, size, usePalette } from "@/ui/theme";

const ACCESS: Record<ClassLessons["access"], string> = localized({
  OWNED: "산 클래스예요",
  MASTER: "마스터 구독으로 모두 볼 수 있어요",
  CREATOR: "내가 만든 클래스예요",
  TEAM: "회사 팀 이용권으로 모두 볼 수 있어요",
  NONE: "미리보기 강의를 볼 수 있어요",
});
const SUB_STATUS = localized({ PENDING: "채점을 기다려요", PASSED: "통과", RETRY: "다시 해 볼까요" } as const);

/** 클래스 상세: 진도 · 강의 · 과제 제출/피드백 · 수료 확인서. 잠긴 강의는 잠금 풀기. */
export default function ClassDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const user = useUser();
  const course = useAsync(() => api.classes.get(Number(id)), [id]);
  const lessons = useAsync(() => api.classes.lessons(Number(id)), [id, user?.id, user?.plan]);
  useFocusEffect(useCallback(() => lessons.reload(), [])); // eslint-disable-line react-hooks/exhaustive-deps
  const [unlock, setUnlock] = useState(false);
  const [sheet, setSheet] = useState<ClassLesson | null>(null);
  const [certBusy, setCertBusy] = useState(false);
  const [certMsg, setCertMsg] = useState<string | null>(null);
  const c = course.data;
  const L = lessons.data;

  const openLesson = (l: ClassLesson) => {
    if (l.locked) return setUnlock(true);
    if (!l.hasVideo) return setSheet(l);
    router.push({ pathname: "/classes/[id]/lesson/[lessonId]", params: { id: String(id), lessonId: String(l.id), title: l.title, assignment: l.assignment ? "1" : "" } });
  };

  const claim = async () => {
    if (!requireLogin(t("수료 확인서는 로그인하면 받을 수 있어요."))) return;
    setCertBusy(true);
    setCertMsg(null);
    try {
      const cert = await api.learning.certificate(Number(id));
      haptic.success();
      lessons.reload();
      router.push({ pathname: "/certificates/[code]", params: { code: cert.code } });
    } catch (e) {
      if (errorCode(e) === "NOT_ELIGIBLE") {
        const f = errorFields(e) ?? {};
        const parts = [f.remainingLessons && Number(f.remainingLessons) > 0 ? t("강의 {n}개", { n: f.remainingLessons }) : "", f.remainingAssignments && Number(f.remainingAssignments) > 0 ? t("과제 {n}개", { n: f.remainingAssignments }) : ""].filter(Boolean);
        setCertMsg(parts.length ? t("{items}를 더 마치면 받을 수 있어요.", { items: parts.join(", ") }) : t("모든 강의를 보고 과제를 통과하면 받을 수 있어요."));
      } else setCertMsg(errorMessage(e));
    } finally {
      setCertBusy(false);
    }
  };

  if (!c) {
    return <Screen back title={t("클래스")}>{course.loading ? <Skeleton height={240} /> : <ErrorState error={course.error} onRetry={course.reload} />}</Screen>;
  }
  const prog = L?.progress;
  const canLearn = !!L && L.access !== "NONE";
  return (
    <Screen back title={t("클래스")} onRefresh={lessons.reload} refreshing={false}>
      <Cover uri={c.coverUrl} style={{ width: "100%", aspectRatio: 1.6 }} rounded={radius.card} />
      <Headline soft={c.creator.displayName} strong={c.title} />
      <Text variant="caption" color={p.muted}>
        {t("{n}강", { n: c.lessons })} · {minutesLabel(c.minutes)} · {levelLabel[c.level]} · {c.includedInMaster ? t("마스터 구독에 포함") : won(c.priceKrw)}
      </Text>
      <Text variant="body">{c.summary}</Text>

      {prog && canLearn ? (
        <View style={[styles.card, glass(p)]} accessibilityLabel={t("진도 {percent}%, {total}강 중 {done}강", { percent: prog.percent, total: prog.total, done: prog.completed })}>
          <View style={styles.rowBetween}>
            <Text variant="bodyBold">{t("내 진도")}</Text>
            <Text variant="bodyBold">{prog.percent}%</Text>
          </View>
          <View style={[styles.bar, { backgroundColor: p.surface }]}>
            <View style={[styles.barFill, { width: `${Math.min(100, prog.percent)}%`, backgroundColor: p.olive }]} />
          </View>
          <Text variant="caption" color={p.muted}>
            {t("{total}강 중 {done}강 끝냈어요", { total: prog.total, done: prog.completed })}
          </Text>
          {prog.certificateCode ? (
            <SecondaryButton label={t("수료 확인서 보기")} icon="ribbon-outline" onPress={() => router.push({ pathname: "/certificates/[code]", params: { code: prog.certificateCode! } })} />
          ) : (
            <SecondaryButton label={certBusy ? t("확인 중…") : t("수료 확인서 받기")} icon="ribbon-outline" onPress={claim} disabled={certBusy} />
          )}
          {certMsg ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {certMsg}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Text variant="h2" style={{ marginTop: 8 }}>
        {t("강의")}
      </Text>
      {L ? (
        <FadeIn style={{ gap: 8 }}>
          <Text variant="caption" color={p.muted}>
            {ACCESS[L.access]}
          </Text>
          {L.lessons
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((l) => (
              <View key={l.id} style={[styles.lesson, glass(p)]}>
                <Pressable
                  onPress={() => openLesson(l)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t("{n}강 {title}", { n: l.order, title: l.title })}${l.locked ? t(", 잠김") : l.completed ? t(", 다 봄") : l.preview ? t(", 미리보기") : ""}${l.assignment ? t(", 과제 있음") : ""}`}
                  style={({ pressed }) => [styles.lessonMain, { opacity: pressed ? 0.75 : 1 }]}
                >
                  {l.completed ? <Ionicons name="checkmark-circle" size={24} color={p.success} /> : <Text variant="bodyBold" color={p.muted} style={{ width: 24, textAlign: "center" }}>{l.order}</Text>}
                  <View style={{ flex: 1 }}>
                    <Text variant="body" color={l.locked ? p.muted : p.text}>
                      {l.title}
                    </Text>
                    <Text variant="caption" color={p.muted}>
                      {t("{n}분", { n: l.minutes })}{l.preview ? ` · ${t("미리보기")}` : ""}
                      {!l.hasVideo ? ` · ${t("영상 준비 중")}` : ""}
                      {l.assignment ? ` · ${t("과제")}` : ""}
                      {l.submission ? ` · ${SUB_STATUS[l.submission.status]}${l.submission.score !== undefined ? ` ${t("{n}점", { n: l.submission.score })}` : ""}` : ""}
                    </Text>
                  </View>
                  <Ionicons name={l.locked ? "lock-closed" : l.hasVideo ? "play-circle-outline" : "document-text-outline"} size={24} color={l.locked ? p.muted : p.text} />
                </Pressable>
                {!l.locked && (l.assignment || l.hasVideo) ? <IconButton icon="ellipsis-horizontal" label={t("{n}강 과제·진도", { n: l.order })} onPress={() => setSheet(l)} /> : null}
              </View>
            ))}
        </FadeIn>
      ) : lessons.loading ? (
        <Skeleton height={160} />
      ) : (
        <ErrorState error={lessons.error} onRetry={lessons.reload} compact />
      )}

      <UnlockSheet
        target={{ kind: "CLASS", id: c.id, title: c.title, priceKrw: c.priceKrw, canBuyOne: !c.includedInMaster || user?.plan !== "MASTER", includedInMaster: c.includedInMaster }}
        visible={unlock}
        onClose={() => setUnlock(false)}
        onUnlocked={() => {
          lessons.reload();
          refreshUser().catch(() => undefined);
        }}
      />
      <LessonSheet classId={c.id} lesson={sheet} onClose={() => setSheet(null)} onChanged={lessons.reload} />
    </Screen>
  );
}

/** 강의 시트: 다 봤어요 표시 · 과제 내용 · 피드백 · 사진 제출. */
function LessonSheet({ classId, lesson, onClose, onChanged }: { classId: number; lesson: ClassLesson | null; onClose: () => void; onChanged: () => void }) {
  const p = usePalette();
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"done" | "submit" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    setPhoto(null);
    setNote("");
    setMsg(null);
  }, [lesson?.id]);
  if (!lesson) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const sub = lesson.submission;

  const markDone = async () => {
    if (!requireLogin(t("진도는 로그인하면 저장돼요."))) return;
    setBusy("done");
    try {
      await api.learning.complete(classId, lesson.id, !lesson.completed);
      haptic.success();
      onChanged();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const submit = async () => {
    if (!photo) return;
    setBusy("submit");
    setMsg(null);
    try {
      const up = await uploadImage(photo, "ASSIGNMENT");
      await api.learning.submit(classId, lesson.id, { photoUploadId: up.id, note: note.trim() || undefined });
      haptic.success();
      setMsg(t("제출했어요. 크리에이터가 채점하면 알림으로 알려 드려요."));
      setPhoto(null);
      onChanged();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet visible={!!lesson} onClose={onClose}>
      <Text variant="h2">
        {t("{n}강", { n: lesson.order })} · {lesson.title}
      </Text>
      <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <SecondaryButton label={lesson.completed ? t("다 봤어요 표시 지우기") : t("다 봤어요")} icon={lesson.completed ? "close-circle-outline" : "checkmark-circle-outline"} onPress={markDone} disabled={busy !== null} />
        {lesson.assignment ? (
          <>
            <ResultCard icon="clipboard-outline" title={t("과제")} summary={lesson.assignment} />
            {sub ? (
              <View style={[styles.card, glass(p)]}>
                <Text variant="bodyBold">
                  {SUB_STATUS[sub.status]}
                  {sub.score !== undefined ? ` · ${t("{n}점", { n: sub.score })}` : ""}
                </Text>
                {sub.feedback ? (
                  <Text variant="body" color={p.muted}>
                    {sub.feedback}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {sub?.status !== "PASSED" && sub?.status !== "PENDING" ? (
              <>
                {photo ? (
                  <View>
                    <Image source={{ uri: photo }} style={styles.preview} contentFit="cover" accessibilityLabel={t("제출할 사진")} />
                    <View style={{ position: "absolute", top: 6, right: 6 }}>
                      <IconButton icon="close" label={t("사진 빼기")} onPress={() => setPhoto(null)} bg="rgba(0,0,0,0.5)" fg="#fff" />
                    </View>
                  </View>
                ) : (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <SecondaryButton label={t("사진 찍기")} icon="camera-outline" onPress={async () => setPhoto((await pickMedia({ camera: true }))?.uri ?? null)} style={{ flex: 1 }} />
                    <SecondaryButton label={t("사진첩")} icon="images-outline" onPress={async () => setPhoto((await pickMedia())?.uri ?? null)} style={{ flex: 1 }} />
                  </View>
                )}
                <Field label={t("한마디 (안 써도 돼요)")} value={note} onChangeText={setNote} maxLength={300} />
              </>
            ) : null}
          </>
        ) : null}
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
      {lesson.assignment && photo ? <PrimaryButton label={t("과제 내기")} onPress={submit} loading={busy === "submit"} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  bar: { height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  lesson: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: radius.small, paddingLeft: 14, paddingRight: 4 },
  lessonMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.buttonH, paddingVertical: 8 },
  preview: { width: "100%", aspectRatio: 1.4, borderRadius: radius.small },
});
