"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind } from "@/lib/errors";
import { useAsync } from "@/lib/hooks";
import { minutesText } from "@/lib/format";
import { SplitView } from "@/components/SplitView";
import { Screen, SecondaryButton } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { CheckIcon, LockIcon } from "@/components/Icons";
import { LessonList } from "../../LessonList";
import { Assignment } from "./Assignment";
import { useAction } from "@/components/v3ui";
import { ClassPaywall } from "../../ClassDetail";
import { TopBar } from "@/components/TopBar";

const CHUNK_MIN = 5; // 5분 볼 때마다 보고(서버는 1~30분 단위를 받는다)

export function LessonPlayer({ classId, lessonId }: { classId: number; lessonId: number }) {
  const { user, ready } = useAuth();
  const course = useAsync(() => api.classes.get(classId), [classId]);
  const lessons = useAsync(() => api.classes.lessons(classId), [classId, user?.id], ready);
  const play = useAsync(() => api.classes.play(classId, lessonId), [classId, lessonId, user?.id], ready);
  const [paywall, setPaywall] = useState(false);

  const list = (lessons.data?.lessons ?? []).slice().sort((a, b) => a.order - b.order);
  const idx = list.findIndex((l) => l.id === lessonId);
  const lesson = list[idx];
  const prev = idx > 0 ? list[idx - 1] : undefined;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : undefined;
  // 마스터 패스로 보는 경우만 시청 분을 보고한다(클래스 풀 배분 근거).
  const reportWatch = lessons.data?.access === "MASTER";

  const playErr = play.error ? errorKind(play.error) : null;
  const canLearn = !!lessons.data && lessons.data.access !== "NONE" && !!user;
  const done = useAction();
  async function markComplete(completed: boolean) {
    if (!canLearn) return;
    const ok = await done.run(async () => { await api.learning.complete(classId, lessonId, completed); return true; }, { redirectOn401: false });
    if (ok) lessons.reload();
  }

  return (
    <Screen>
      <TopBar title={t("강의")} backHref={`/classes/${classId}`} />
      <div className="mt-2">
        <SplitView paneLabel={t("강의 목록")} pane={
          <section>
            <h2 className="mb-3 text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{t("강의 목록")}</h2>
            {lessons.loading ? <Skeleton className="h-64" /> : <LessonList classId={classId} lessons={list} currentId={lessonId} onLocked={() => setPaywall(true)} />}
          </section>
        }>
          {play.loading || !ready ? <Skeleton className="aspect-video w-full" /> : play.data ? (
            <Video key={play.data.url} classId={classId} url={play.data.url} kind={play.data.kind} report={reportWatch} onExpired={play.reload}
              onEnded={() => { if (lesson && !lesson.completed) void markComplete(true); }} />
          ) : playErr === "plan" || playErr === "unauthorized" ? (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 card p-[18px] text-center">
              <LockIcon size={32} />
              <p className="text-[17px] font-extrabold">{playErr === "unauthorized" ? t("로그인하면 볼 수 있어요") : t("이 강의는 잠겨 있어요")}</p>
              {playErr === "unauthorized"
                ? <SecondaryButton href={`/login?next=${encodeURIComponent(`/classes/${classId}/lessons/${lessonId}`)}`}>{t("로그인하기")}</SecondaryButton>
                : <SecondaryButton onClick={() => setPaywall(true)}>{t("여는 방법 보기")}</SecondaryButton>}
            </div>
          ) : playErr === "notfound" ? (
            <EmptyState emoji="🎬" title={t("아직 영상이 없어요")} body={t("크리에이터가 영상을 올리면 볼 수 있어요.")} />
          ) : <ErrorState error={play.error} onRetry={play.reload} />}

          <h1 className="mt-5 text-[24px] font-bold leading-snug">{lesson ? t("{n}강. {title}", { n: lesson.order, title: lesson.title }) : t("강의")}</h1>
          {lesson && <p className="text-[15px] text-muted">{minutesText(lesson.minutes)}{lesson.preview ? `, ${t("미리 보기")}` : ""}</p>}
          {lesson && canLearn && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => markComplete(!lesson.completed)} disabled={done.busy} aria-pressed={!!lesson.completed}
                className={`min-h-12 rounded-[20px] px-5 font-bold disabled:opacity-50 ${lesson.completed ? "bg-sage text-on-sage" : "border border-line"}`}>
                {lesson.completed && <CheckIcon size={15} className="mr-1.5 inline" />}{t("다 봤어요")}
              </button>
              {lesson.completed && <span className="text-[13px] text-muted">{t("다시 누르면 ‘안 봤어요’로 돌려요. 영상을 끝까지 보면 저절로 체크돼요.")}</span>}
              {done.error ? <p role="alert" className="w-full text-[14px] font-semibold">{t("진도를 저장하지 못했어요. 다시 해 봐요.")}</p> : null}
            </div>
          )}
          {lesson?.assignment && canLearn && <Assignment classId={classId} lesson={lesson} onSubmitted={lessons.reload} />}
          <div className="mt-5 grid grid-cols-2 gap-3">
            {prev ? <SecondaryButton href={`/classes/${classId}/lessons/${prev.id}`}>{t("이전 강의")}</SecondaryButton> : <span />}
            {next && (next.locked
              ? <SecondaryButton onClick={() => setPaywall(true)}>{t("다음 강의 (잠김)")}</SecondaryButton>
              : <SecondaryButton href={`/classes/${classId}/lessons/${next.id}`}>{t("다음 강의")}</SecondaryButton>)}
          </div>
        </SplitView>
      </div>
      {course.data && <ClassPaywall open={paywall} onClose={() => setPaywall(false)} c={course.data} onBought={() => { setPaywall(false); lessons.reload(); play.reload(); }} />}
    </Screen>
  );
}

function Video({ classId, url, kind, report, onExpired, onEnded }: { classId: number; url: string; kind: "MP4" | "HLS" | "EXTERNAL"; report: boolean; onExpired: () => void; onEnded?: () => void }) {
  const played = useRef(0); // 실제로 재생된 초(건너뛰기 제외)
  const last = useRef<number | null>(null);
  const retried = useRef(false);

  const flush = useCallback((minMinutes = 1) => {
    if (!report) return;
    const m = Math.min(30, Math.floor(played.current / 60));
    if (m < minMinutes) return;
    played.current -= m * 60;
    void api.classes.watch(classId, m).catch(() => undefined);
  }, [classId, report]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); flush(); };
  }, [flush]);

  return (
    <div>
      <video src={url} controls playsInline preload="metadata" className="aspect-video w-full rounded-[20px] bg-black"
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (last.current !== null && !v.paused) {
            const d = v.currentTime - last.current;
            // 배속으로 봐도 실제로 본 시간만 센다(영상 시간 ÷ 배속).
            if (d > 0 && d < 5 * v.playbackRate) played.current += d / (v.playbackRate || 1);
          }
          last.current = v.currentTime;
          if (played.current >= CHUNK_MIN * 60) flush(CHUNK_MIN);
        }}
        onSeeking={() => { last.current = null; }}
        onPause={() => flush()}
        onEnded={() => { flush(); onEnded?.(); }}
        onError={() => { if (!retried.current) { retried.current = true; onExpired(); } }} />
      {kind === "HLS" && <p className="mt-2 text-[13px] text-muted">{t("영상이 안 나오면 Safari나 앱에서 열어 봐요.")}</p>}
      {kind === "EXTERNAL" && <p className="mt-2 text-[14px]"><a href={url} target="_blank" rel="noreferrer" className="underline">{t("영상이 안 나오면 새 창에서 열기")}</a></p>}
    </div>
  );
}
