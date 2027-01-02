"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Answer, ThreadDetail } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateTimeText } from "@/lib/format";
import { boardLabel } from "@/lib/labels";
import { PrimaryButton, Screen } from "@/components/ui";
import { ConfirmCard } from "@/components/Cards";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, UserName, useAction, useToast } from "@/components/v3ui";
import { ReportButton } from "@/components/ReportSheet";
import { errorKind } from "@/lib/errors";
import { TopBar } from "@/components/TopBar";
import { CheckIcon, Glyph } from "@/components/Icons";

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

  const th = d?.thread;
  const accepted = d?.answers.some((a) => a.accepted);
  const answers = (d?.answers ?? []).slice().sort((a, b) => Number(b.accepted) - Number(a.accepted));

  return (
    <Screen className="max-w-3xl">
      <TopBar title={t("질문")} backHref="/community" />
      {!ready || (q.loading && !d) ? <Skeleton className="mt-4 h-80" />
        : q.error && !d ? <div className="mt-4">{errorKind(q.error) === "notfound" ? <EmptyState emoji="💬" title={t("글을 찾을 수 없어요")} body={t("지워졌을 수 있어요.")} /> : <ErrorState error={q.error} onRetry={q.reload} />}</div>
        : th && d ? (
          <>
            <article className="mt-3">
              <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
                <span className="rounded-[14px] bg-stone px-2 leading-6">{boardLabel[th.board]}</span>
                {th.expertRequested && <span className="rounded-[14px] bg-sd-brand-weak px-2 leading-6 text-[#80590a]">{t("전문가 상담")}</span>}
                <span className="text-muted">{th.status === "ANSWERED" ? t("답을 찾았어요") : th.status === "CLOSED" ? t("닫힌 질문") : t("답을 기다려요")}</span>
              </p>
              <h1 className="mt-2 text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{th.title}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[14px] text-muted"><UserName u={th.author} /> {dateTimeText(th.createdAt)}</p>
              <p className="mt-4 whitespace-pre-line text-[16px] leading-7">{th.body}</p>
              {th.photoUrls.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {th.photoUrls.map((u, i) => (
                    <a key={i} href={u} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-[14px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt={t("첨부 사진 {n}", { n: i + 1 })} loading="lazy" className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
              {th.recipe && <Link href={`/recipes/${th.recipe.slug}`} className="mt-4 inline-flex min-h-12 items-center rounded-[15px] border border-line bg-white px-4 text-[15px] font-medium"><Glyph e="🍳" size={17} className="mr-1.5" />{th.recipe.title}</Link>}
              {th.expertRequested && !accepted && <p className="mt-4 rounded-[14px] bg-stone px-4 py-3 text-[14px]">{t("전문가 상담 질문이에요. 검수 크리에이터가 48시간 안에 답해요.")}</p>}
              <div className="mt-2 flex justify-end"><ReportButton targetType="THREAD" targetId={th.id} /></div>
            </article>

            <h2 className="mt-6 text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{t("답변 {n}개", { n: answers.length })}</h2>
            <ActionError className="mt-2" error={act.error} />
            {!answers.length ? <p className="mt-3 card p-[18px] text-[15px] text-muted">{t("아직 답변이 없어요. 아는 게 있다면 먼저 알려 주세요.")}</p> : (
              <ul className="mt-3 space-y-3">
                {answers.map((a) => (
                  <li key={a.id} className={`rounded-[20px] border p-5 ${a.accepted ? "border-ok-soft border-2" : "border-line"}`}>
                    {a.accepted && <p className="mb-2 text-[14px] font-extrabold text-[#80590a]"><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{t("질문한 사람이 채택한 답이에요")}</p>}
                    <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted"><UserName u={a.author} /> {dateTimeText(a.createdAt)}</p>
                    <p className="mt-2 whitespace-pre-line text-[16px] leading-7">{a.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => (user ? helpful(a) : askLogin())} disabled={a.helpfulByMe} aria-pressed={a.helpfulByMe}
                        className={`min-h-12 rounded-[14px] px-4 text-[14px] font-bold ${a.helpfulByMe ? "border border-sage bg-sage text-on-sage" : "border border-line bg-stone"}`}><Glyph e="👍" size={17} className="mr-1.5" />{t("도움돼요 {n}", { n: a.helpful })}</button>
                      {d.canAccept && !accepted && <button type="button" onClick={() => setAccepting(a)} className="min-h-12 rounded-[15px] border border-line bg-white px-4 text-[14px] font-bold">{t("채택하기")}</button>}
                      <span className="flex-1" />
                      <ReportButton targetType="ANSWER" targetId={a.id} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <AnswerForm threadId={th.id} closed={th.status === "CLOSED"} onAnswered={(a) => { setD((x) => x && { ...x, answers: [...x.answers, a], thread: { ...x.thread, answerCount: x.thread.answerCount + 1 } }); toast.show(t("답변을 올렸어요")); }} />
            <ConfirmCard open={!!accepting} title={t("이 답을 채택할까요?")} confirmLabel={t("채택하기")} accent={false} busy={act.busy}
              points={[t("채택한 답은 맨 위에 보여요."), t("답한 사람에게 알림이 가요."), t("한 번 채택하면 바꿀 수 없어요.")]}
              onCancel={() => setAccepting(null)}
              onConfirm={async () => {
                const a = accepting; if (!a) return;
                const ok = await act.run(async () => { await api.community.accept(a.id); return true; });
                setAccepting(null);
                if (ok) { setD((x) => x && { ...x, canAccept: false, thread: { ...x.thread, acceptedAnswerId: a.id, status: "ANSWERED" }, answers: x.answers.map((y) => ({ ...y, accepted: y.id === a.id })) }); toast.show(t("채택했어요")); }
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
  if (closed) return <p className="mt-6 text-[15px] text-muted">{t("닫힌 질문이라 답을 더 달 수 없어요.")}</p>;
  if (!user) return <p className="mt-6 rounded-[18px] bg-stone px-4 py-[15px] text-[15px]"><Link href={`/login?next=${encodeURIComponent(`/community/${threadId}`)}`} className="font-bold underline">{t("로그인")}</Link>{t("하면 답을 달 수 있어요.")}</p>;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const a = await act.run(() => api.community.answer(threadId, body.trim()));
    if (a) { setBody(""); onAnswered(a); }
  }
  return (
    <form onSubmit={submit} className="mt-6 space-y-3 card p-[18px]">
      <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("답변 쓰기")}</span>
        <textarea required rows={4} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("해 본 방법과 이유를 쉬운 말로 알려 주세요")}
          className="w-full rounded-[16px] border border-line bg-white p-4 text-[16px] outline-none focus:border-sage" /></label>
      <ActionError error={act.error} />
      <PrimaryButton type="submit" disabled={act.busy || !body.trim()} accent={false}>{act.busy ? t("올리는 중…") : t("답변 올리기")}</PrimaryButton>
    </form>
  );
}
