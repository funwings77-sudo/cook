"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Answer, ThreadDetail } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateTimeText } from "@/lib/format";
import { boardLabel } from "@/lib/labels";
import { PrimaryButton, Screen } from "@/components/ui";
import { ConfirmCard } from "@/components/Cards";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, UserName, useAction, useToast } from "@/components/v3ui";
import { ReportButton } from "@/components/ReportSheet";
import { ArrowLeft } from "@/components/Icons";
import { errorKind } from "@/lib/errors";

export function ThreadClient({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.community.thread(id), [id, user?.id], ready && Number.isFinite(id));
  const [d, setD] = useState<ThreadDetail | null>(null);
  const [accepting, setAccepting] = useState<Answer | null>(null);
  const act = useAction();
  const toast = useToast();
  useEffect(() => { if (q.data) setD(q.data); }, [q.data]);

  async function helpful(a: Answer) {
    if (a.helpfulByMe) return;
    setD((x) => x && { ...x, answers: x.answers.map((y) => (y.id === a.id ? { ...y, helpful: y.helpful + 1, helpfulByMe: true } : y)) });
    const ok = await act.run(async () => { await api.community.helpful(a.id); return true; });
    if (!ok) setD((x) => x && { ...x, answers: x.answers.map((y) => (y.id === a.id ? a : y)) });
  }

  const t = d?.thread;
  const accepted = d?.answers.some((a) => a.accepted);
  const answers = (d?.answers ?? []).slice().sort((a, b) => Number(b.accepted) - Number(a.accepted));

  return (
    <Screen className="max-w-3xl">
      <Link href="/community" className="inline-flex min-h-12 items-center gap-2 font-bold"><ArrowLeft size={20} /> 커뮤니티</Link>
      {!ready || (q.loading && !d) ? <Skeleton className="mt-4 h-80" />
        : q.error && !d ? <div className="mt-4">{errorKind(q.error) === "notfound" ? <EmptyState emoji="💬" title="글을 찾을 수 없어요" body="지워졌을 수 있어요." /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : t && d ? (
          <>
            <article className="mt-3">
              <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
                <span className="rounded-[20px] bg-stone px-2 leading-6">{boardLabel[t.board]}</span>
                {t.expertRequested && <span className="rounded-[20px] bg-olive px-2 leading-6 text-white">전문가 상담</span>}
                <span className="text-muted">{t.status === "ANSWERED" ? "답을 찾았어요" : t.status === "CLOSED" ? "닫힌 질문" : "답을 기다려요"}</span>
              </p>
              <h1 className="mt-2 font-serif text-[26px] font-bold leading-snug">{t.title}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[14px] text-muted"><UserName u={t.author} /> · {dateTimeText(t.createdAt)}</p>
              <p className="mt-4 whitespace-pre-line text-[16px] leading-7">{t.body}</p>
              {t.photoUrls.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {t.photoUrls.map((u, i) => (
                    <a key={i} href={u} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-[14px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt={`첨부 사진 ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {t.recipe && <Link href={`/recipes/${t.recipe.slug}`} className="mt-4 inline-flex min-h-12 items-center rounded-[20px] border border-line px-4 text-[15px] font-semibold">🍳 {t.recipe.title}</Link>}
              {t.expertRequested && !accepted && <p className="mt-4 rounded-[14px] bg-stone px-4 py-3 text-[14px]">전문가 상담 질문이에요. 검수 크리에이터가 48시간 안에 답해요.</p>}
              <div className="mt-2 flex justify-end"><ReportButton targetType="THREAD" targetId={t.id} /></div>
            </article>

            <h2 className="mt-6 text-lg font-extrabold">답변 {answers.length}개</h2>
            <ActionError className="mt-2" error={act.error} />
            {!answers.length ? <p className="mt-3 rounded-[22px] border border-line p-5 text-[15px] text-muted">아직 답변이 없어요. 아는 게 있다면 먼저 알려 주세요.</p> : (
              <ul className="mt-3 space-y-3">
                {answers.map((a) => (
                  <li key={a.id} className={`rounded-[22px] border p-5 ${a.accepted ? "border-olive border-2" : "border-line"}`}>
                    {a.accepted && <p className="mb-2 text-[14px] font-extrabold text-olive dark:text-ok">✓ 질문한 사람이 채택한 답이에요</p>}
                    <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted"><UserName u={a.author} /> · {dateTimeText(a.createdAt)}</p>
                    <p className="mt-2 whitespace-pre-line text-[16px] leading-7">{a.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => (user ? helpful(a) : act.run(() => api.community.helpful(a.id)))} disabled={a.helpfulByMe} aria-pressed={a.helpfulByMe}
                        className={`min-h-12 rounded-[20px] px-4 text-[14px] font-bold ${a.helpfulByMe ? "bg-inverse text-inverse-fg" : "bg-stone"}`}>👍 도움돼요 {a.helpful}</button>
                      {d.canAccept && !accepted && <button type="button" onClick={() => setAccepting(a)} className="min-h-12 rounded-[20px] border border-line px-4 text-[14px] font-bold">채택하기</button>}
                      <span className="flex-1" />
                      <ReportButton targetType="ANSWER" targetId={a.id} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <AnswerForm threadId={t.id} closed={t.status === "CLOSED"} onAnswered={(a) => { setD((x) => x && { ...x, answers: [...x.answers, a], thread: { ...x.thread, answerCount: x.thread.answerCount + 1 } }); toast.show("답변을 올렸어요"); }} />
            <ConfirmCard open={!!accepting} title="이 답을 채택할까요?" confirmLabel="채택하기" accent={false} busy={act.busy}
              points={["채택한 답은 맨 위에 보여요.", "답한 사람에게 알림이 가요.", "한 번 채택하면 바꿀 수 없어요."]}
              onCancel={() => setAccepting(null)}
              onConfirm={async () => {
                const a = accepting; if (!a) return;
                const ok = await act.run(async () => { await api.community.accept(a.id); return true; });
                setAccepting(null);
                if (ok) { setD((x) => x && { ...x, canAccept: false, thread: { ...x.thread, acceptedAnswerId: a.id, status: "ANSWERED" }, answers: x.answers.map((y) => ({ ...y, accepted: y.id === a.id })) }); toast.show("채택했어요"); }
              }} />
          </>
        ) : null}
      {toast.node}
    </Screen>
  );
}

function AnswerForm({ threadId, closed, onAnswered }: { threadId: number; closed: boolean; onAnswered: (a: Answer) => void }) {
  const { user } = useAuth();
  const [body, setBody] = useState("");
  const act = useAction();
  if (closed) return <p className="mt-6 text-[15px] text-muted">닫힌 질문이라 답을 더 달 수 없어요.</p>;
  if (!user) return <p className="mt-6 rounded-[22px] bg-stone p-4 text-[15px]"><Link href={`/login?next=${encodeURIComponent(`/community/${threadId}`)}`} className="font-bold underline">로그인</Link>하면 답을 달 수 있어요.</p>;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const a = await act.run(() => api.community.answer(threadId, body.trim()));
    if (a) { setBody(""); onAnswered(a); }
  }
  return (
    <form onSubmit={submit} className="mt-6 space-y-3 rounded-[22px] border border-line p-5">
      <label className="block"><span className="mb-1 block text-[15px] font-bold">답변 쓰기</span>
        <textarea required rows={4} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="해 본 방법과 이유를 쉬운 말로 알려 주세요"
          className="w-full rounded-[14px] border border-line bg-stone p-4 text-[16px] outline-none focus:border-fg" /></label>
      <ActionError error={act.error} />
      <PrimaryButton type="submit" disabled={act.busy || !body.trim()} accent={false}>{act.busy ? "올리는 중…" : "답변 올리기"}</PrimaryButton>
    </form>
  );
}
