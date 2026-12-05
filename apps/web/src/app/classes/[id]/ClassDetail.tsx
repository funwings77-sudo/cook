"use client";

import Link from "next/link";
import { useState } from "react";
import type { ClassCourse, ClassLessons } from "@sotdam/shared";
import { won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { useCheckout } from "@/lib/checkout";
import { level, minutesText } from "@/lib/format";
import { Cover } from "@/components/Cover";
import { PaywallSheet } from "@/components/PaywallSheet";
import { SplitView } from "@/components/SplitView";
import { PrimaryButton, Screen, SecondaryButton } from "@/components/ui";
import { ErrorState, Skeleton } from "@/components/states";
import { ArrowLeft } from "@/components/Icons";
import { ApiClientError } from "@sotdam/shared";
import { ActionError, useAction } from "@/components/v3ui";
import { TeamBanner } from "@/components/TeamBanner";
import { LessonList } from "./LessonList";
import { LiveCard } from "@/components/LiveCard";

const accessText: Record<ClassLessons["access"], string> = {
  OWNED: "산 클래스예요. 모든 강의를 볼 수 있어요.",
  MASTER: "마스터 구독에 포함된 클래스예요. 모든 강의를 볼 수 있어요.",
  CREATOR: "내가 만든 클래스예요.",
  TEAM: "회사 팀 이용권으로 모든 강의를 볼 수 있어요.",
  NONE: "미리 보기 강의만 볼 수 있어요.",
};

export function ClassDetail({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const course = useAsync(() => api.classes.get(id), [id], Number.isFinite(id));
  const lessons = useAsync(() => api.classes.lessons(id), [id, user?.id], ready && Number.isFinite(id));
  const [paywall, setPaywall] = useState(false);

  return (
    <Screen>
      <Link href="/classes" className="inline-flex min-h-12 items-center gap-2 font-bold"><ArrowLeft size={20} /> 클래스 목록</Link>
      {course.loading ? <Skeleton className="mt-4 h-80" /> : course.error || !course.data ? (
        <div className="mt-4"><ErrorState error={course.error ?? new Error("notfound")} onRetry={course.reload} /></div>
      ) : (
        <div className="mt-2">
          <SplitView paneLabel="강의 목록" pane={
            <section>
              <h2 className="mb-3 text-lg font-extrabold">강의 {lessons.data?.lessons.length ?? course.data.lessons}개</h2>
              {lessons.loading ? <Skeleton className="h-64" /> : lessons.error ? <ErrorState compact error={lessons.error} onRetry={lessons.reload} />
                : <LessonList classId={id} lessons={lessons.data?.lessons ?? []} onLocked={() => setPaywall(true)} />}
            </section>
          }>
            <Overview c={course.data} lessons={lessons.data} onLocked={() => setPaywall(true)} onBought={lessons.reload} />
          </SplitView>
          <ClassPaywall open={paywall} onClose={() => setPaywall(false)} c={course.data} onBought={() => { setPaywall(false); lessons.reload(); }} />
        </div>
      )}
    </Screen>
  );
}

function Overview({ c, lessons, onBought }: { c: ClassCourse; lessons?: ClassLessons; onLocked: () => void; onBought: () => void }) {
  const { user } = useAuth();
  const checkout = useCheckout();
  const first = lessons?.lessons.slice().sort((a, b) => a.order - b.order).find((l) => !l.locked && l.hasVideo);
  const hasAll = lessons && lessons.access !== "NONE";
  return (
    <article>
      <div className="aspect-[16/9] overflow-hidden rounded-[22px]"><Cover src={c.coverUrl} alt={c.title} /></div>
      <h1 className="mt-4 font-serif text-[28px] font-bold leading-tight">{c.title}</h1>
      <p className="text-[15px] text-muted">{c.creator.displayName} · {c.lessons}강 · {minutesText(c.minutes)} · {level(c.level)}</p>
      <p className="mt-3 text-[16px]">{c.summary}</p>
      {lessons && <p className="mt-4 text-[15px] font-semibold">{accessText[lessons.access]}</p>}
      {lessons?.access === "NONE" && <TeamBanner className="mt-3" />}
      {lessons && lessons.access !== "NONE" && lessons.progress && <Progress classId={c.id} p={lessons.progress} onIssued={onBought} />}

      <div className="mt-6 space-y-3">
        {hasAll ? (
          first ? <PrimaryButton href={`/classes/${c.id}/lessons/${first.id}`}>강의 보기</PrimaryButton> : <p className="text-muted">영상이 곧 올라와요.</p>
        ) : (
          <>
            <PrimaryButton onClick={() => checkout.start({ kind: "CLASS", targetId: c.id }, { loggedIn: !!user, onDone: onBought })} disabled={checkout.busy}>
              {checkout.busy ? "결제를 준비하는 중…" : `${won(c.priceKrw)}에 클래스 사기`}
            </PrimaryButton>
            {c.includedInMaster && <SecondaryButton href="/pricing" className="w-full">마스터 구독이면 무료로 봐요</SecondaryButton>}
            {first && <SecondaryButton href={`/classes/${c.id}/lessons/${first.id}`} className="w-full">미리 보기 강의 보기</SecondaryButton>}
          </>
        )}
        {checkout.error && <p role="alert" className="font-semibold">{checkout.error}</p>}
      </div>
      <ClassLives classId={c.id} />
    </article>
  );
}

/** 잠긴 강의: 클래스 사기(CLASS) 또는 마스터 구독 안내 */
export function ClassPaywall({ open, onClose, c, onBought }: { open: boolean; onClose: () => void; c: ClassCourse; onBought: () => void }) {
  return (
    <PaywallSheet open={open} onClose={onClose} title="이 강의는 잠겨 있어요"
      reason={c.includedInMaster ? "클래스를 사거나 마스터 구독을 하면 모든 강의를 볼 수 있어요." : "클래스를 사면 모든 강의를 볼 수 있어요."}
      perks={c.includedInMaster ? ["마스터 구독이면 이 클래스를 포함한 마스터 클래스를 모두 봐요", "구독 레시피 전체 단계", "광고 없이 보기"] : ["모든 강의를 언제든 다시 보기", "미리 보기 강의는 지금도 무료"]}
      purchase={{ kind: "CLASS", targetId: c.id, priceKrw: c.priceKrw, label: "이 클래스 사기" }}
      onPurchased={onBought} />
  );
}

/** 진도 막대 + 수료 확인서. 확인서는 솥담 확인서이며 공인 자격이 아니다. */
function Progress({ classId, p, onIssued }: { classId: number; p: NonNullable<ClassLessons["progress"]>; onIssued: () => void }) {
  const act = useAction();
  const [code, setCode] = useState<string | undefined>(p.certificateCode);
  async function claim() {
    const cert = await act.run(() => api.learning.certificate(classId));
    if (cert) { setCode(cert.code); onIssued(); }
  }
  const err = act.error;
  const notEligible = err instanceof ApiClientError && err.body?.code === "NOT_ELIGIBLE";
  const f = notEligible ? (err as ApiClientError).body.fields ?? {} : {};
  const remain = [f.remainingLessons && Number(f.remainingLessons) > 0 ? `강의 ${f.remainingLessons}개` : null, f.remainingAssignments && Number(f.remainingAssignments) > 0 ? `과제 ${f.remainingAssignments}개` : null].filter(Boolean);
  return (
    <section aria-label="진도" className="mt-5 rounded-[22px] border border-line p-5">
      <div className="flex items-end justify-between">
        <p className="font-bold">{p.total}강 중 {p.completed}강 끝</p>
        <p className="text-[14px] text-muted">{Math.round(p.percent)}%</p>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-stone" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.percent)} aria-label="진도">
        <div className="h-full rounded-full bg-olive transition-[width] duration-300" style={{ width: `${Math.min(100, p.percent)}%` }} />
      </div>
      {code ? (
        <Link href={`/certificates/${encodeURIComponent(code)}`} className="mt-4 inline-flex min-h-12 items-center rounded-[28px] bg-stone px-5 font-bold">🎓 수료 확인서 보기</Link>
      ) : (
        <div className="mt-4">
          <button type="button" onClick={claim} disabled={act.busy || p.percent < 100} className="min-h-12 rounded-[28px] border border-line px-5 font-bold disabled:opacity-50">
            {act.busy ? "확인하는 중…" : "수료 확인서 받기"}
          </button>
          {p.percent < 100 && <p className="mt-1 text-[13px] text-muted">모든 강의를 보고 과제를 통과하면 받을 수 있어요.</p>}
        </div>
      )}
      {notEligible ? <p role="alert" className="mt-2 text-[15px] font-semibold">아직 조금 남았어요{remain.length ? ` — ${remain.join(", ")}` : f.remaining ? ` — ${f.remaining}개` : ""}를 끝내면 받을 수 있어요.</p> : <ActionError className="mt-2" error={err} />}
      <p className="mt-2 text-[12px] text-muted">수료 확인서는 솥담 확인서이며 국가·민간 공인 자격이 아니에요.</p>
    </section>
  );
}

/** 이 클래스에 딸린 라이브(클래스 구매자·마스터 패스는 무료). 없으면 숨긴다. */
function ClassLives({ classId }: { classId: number }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.lives.list({ classId }), [classId, user?.id], ready);
  if (q.loading || q.error || !q.data?.items.length) return null;
  return (
    <section aria-labelledby="class-lives" className="mt-8">
      <h2 id="class-lives" className="mb-3 text-lg font-extrabold">이 클래스의 라이브</h2>
      <ul className="space-y-3">{q.data.items.map((l) => <li key={l.id}><LiveCard l={l} /></li>)}</ul>
    </section>
  );
}
