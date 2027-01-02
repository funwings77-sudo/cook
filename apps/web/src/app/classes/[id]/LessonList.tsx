"use client";

import Link from "next/link";
import type { ClassLesson } from "@sotdam/shared";
import { localized, t } from "@sotdam/shared";
import { minutesText } from "@/lib/format";
import { CheckIcon, Glyph, LockIcon } from "@/components/Icons";

export const submissionLabel = localized({ PENDING: "채점 중", PASSED: "통과", RETRY: "다시 해 봐요" } as const);

/** 강의 목록(넓은 화면에서는 오른쪽 패널). 잠긴 강의는 onLocked로 넘긴다. */
export function LessonList({ classId, lessons, currentId, onLocked }: {
  classId: number; lessons: ClassLesson[]; currentId?: number; onLocked: (l: ClassLesson) => void;
}) {
  const sorted = lessons.slice().sort((a, b) => a.order - b.order);
  if (!sorted.length) return <p className="card p-[18px] text-[15px] text-muted">{t("아직 올라온 강의가 없어요.")}</p>;
  return (
    <ol className="divide-y divide-line card">
      {sorted.map((l) => {
        const current = l.id === currentId;
        const inner = (
          <>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-[14px] font-extrabold ${l.completed ? "bg-sage text-on-sage" : current ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}
              aria-label={l.completed ? t("{n}강, 다 봤어요", { n: l.order }) : undefined}>{l.completed ? <CheckIcon size={14} /> : l.order}</span>
            <span className="flex-1">
              <span className={`block text-[15px] leading-snug ${current ? "font-extrabold" : "font-semibold"}`}>{l.title}</span>
              <span className="block text-[13px] text-muted">
                {minutesText(l.minutes)}{l.preview ? `, ${t("미리 보기")}` : ""}{!l.hasVideo ? `, ${t("영상 준비 중")}` : ""}
                {l.assignment ? `, ${t("과제 {status}", { status: l.submission ? submissionLabel[l.submission.status] : t("제출 전") })}` : ""}
              </span>
            </span>
            {l.locked ? <LockIcon size={18} className="text-muted" /> : <span aria-hidden><Glyph e="▶" size={22} /></span>}
          </>
        );
        const cls = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left";
        return (
          <li key={l.id} aria-current={current ? "true" : undefined}>
            {l.locked
              ? <button type="button" onClick={() => onLocked(l)} className={cls} aria-label={t("{title} (잠겨 있어요)", { title: l.title })}>{inner}</button>
              : <Link href={`/classes/${classId}/lessons/${l.id}`} className={cls}>{inner}</Link>}
          </li>
        );
      })}
    </ol>
  );
}
