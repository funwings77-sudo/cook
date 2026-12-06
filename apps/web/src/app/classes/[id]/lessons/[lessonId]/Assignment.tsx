"use client";

import { useEffect, useState } from "react";
import type { ClassLesson } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { SecondaryButton } from "@/components/ui";
import { ActionError, FilePick, useAction } from "@/components/v3ui";
import { submissionLabel } from "../../LessonList";

/** 과제: 사진 제출 → 크리에이터 채점(통과·다시). 다시 해 봐요면 다시 낼 수 있다. */
export function Assignment({ classId, lesson, onSubmitted }: { classId: number; lesson: ClassLesson; onSubmitted: () => void }) {
  const mine = useAsync(() => api.learning.mySubmissions(classId), [classId, lesson.id]);
  const latest = (mine.data ?? []).filter((s) => s.lessonId === lesson.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const status = latest?.status ?? lesson.submission?.status;
  const score = latest?.score ?? lesson.submission?.score;
  const feedback = latest?.feedback ?? lesson.submission?.feedback;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const act = useAction();
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const canSubmit = !status || status === "RETRY";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    const res = await act.run(async () => {
      const up = await uploadFile(file, "ASSIGNMENT");
      return api.learning.submit(classId, lesson.id, { photoUploadId: up.id, note: note.trim() || undefined });
    });
    if (res) { setFile(null); setPreview(null); setNote(""); mine.reload(); onSubmitted(); }
  }

  return (
    <section aria-label={t("과제")} className="mt-6 rounded-[18px] glass p-5">
      <h2 className="font-extrabold">{t("과제")}</h2>
      <p className="mt-1 whitespace-pre-line text-[16px]">{lesson.assignment}</p>
      {status && (
        <div className={`mt-3 rounded-[14px] px-4 py-3 text-[15px] ${status === "PASSED" ? "bg-olive text-white" : "bg-stone"}`}>
          <p className="font-bold">{submissionLabel[status]}{score !== undefined ? ` · ${t("{n}점", { n: score })}` : ""}{latest?.gradedAt ? ` · ${dateText(latest.gradedAt)}` : ""}</p>
          {feedback && <p className="mt-1">{feedback}</p>}
          {status === "PENDING" && <p className="mt-1 text-[14px] opacity-80">{t("크리에이터가 사진을 보고 채점해요. 결과는 알림으로 알려 드려요.")}</p>}
        </div>
      )}
      {latest?.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={latest.photoUrl} alt={t("낸 과제 사진")} loading="lazy" className="mt-3 h-32 w-32 rounded-[14px] object-cover" />
      )}
      {canSubmit && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt={t("고른 사진")} className="h-20 w-20 rounded-[10px] object-cover" />
            )}
            <FilePick accept="image/jpeg,image/png,image/webp,image/heic" label={file ? t("사진 바꾸기") : `📷 ${t("과제 사진 고르기")}`} onPick={(fs) => { setFile(fs[0]); setPreview(URL.createObjectURL(fs[0])); }} />
          </div>
          <label className="block"><span className="sr-only">{t("한마디(선택)")}</span>
            <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={t("한마디(선택): 어려웠던 점")} className="h-12 w-full rounded-[14px] border border-line bg-stone px-4 text-[15px] outline-none focus:border-fg" /></label>
          <ActionError error={act.error} />
          <SecondaryButton type="submit" disabled={act.busy || !file} className="w-full">{act.busy ? t("내는 중…") : status === "RETRY" ? t("다시 내기") : t("과제 내기")}</SecondaryButton>
        </form>
      )}
    </section>
  );
}
