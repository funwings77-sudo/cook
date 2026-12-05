"use client";
import { useState } from "react";
import type { Board, Thread } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { dateTimeLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const BOARD: Record<Board, string> = { COOKING: "요리", BAKING: "제빵·제과", FERMENT: "발효", GENERAL: "자유" };
const ANSWER_HOURS = 48;

/** 질문 시각부터 48시간 중 남은 시간 */
function timeLeft(createdAt: string): { text: string; late: boolean } {
  const due = new Date(createdAt).getTime() + ANSWER_HOURS * 3600_000;
  const ms = due - Date.now();
  if (!Number.isFinite(ms)) return { text: "", late: false };
  if (ms <= 0) return { text: "답변 기한이 지났어요", late: true };
  const h = Math.floor(ms / 3600_000);
  return { text: h >= 1 ? `${h}시간 남음` : `${Math.max(1, Math.floor(ms / 60_000))}분 남음`, late: false };
}

const threadUrl = (id: number) => `${WEB_URL.replace(/\/$/, "")}/community/${id}`;

export default function ExpertQuestionsPage() {
  const list = useLoad(() => api.studio.expertQuestions(), []);
  const [answered, setAnswered] = useState<string>();

  return (
    <>
      <PageHeader
        title="전문가 상담"
        desc={`구독 회원이 전문가에게 물은 질문이에요. ${ANSWER_HOURS}시간 안에 답해 주세요. 질문자가 답변을 채택하면 내 레시피에 요리 완료와 같은 배분 점수가 쌓여요.`}
        actions={<Button variant="outline" onClick={list.reload}>새로고침</Button>}
      />
      <Notice tone="neutral">
        내 검수(검증됨) 공개 레시피가 있는 분류(요리·제빵·발효)의 질문만 보여요. 먼저 답한 전문가가 있어도 질문자가 채택하기 전까지는 함께 답할 수 있어요.
      </Notice>
      {answered && <div className="mt-3"><Notice tone="ok">{answered}</Notice></div>}
      <div className="mt-4">
        <Async state={list} rows={4} empty={(d) => (d.length === 0 ? <Empty title="기다리는 질문이 없어요" desc="새 질문이 오면 알림으로 알려 드려요." /> : null)}>
          {(d) => (
            <ul className="space-y-3">
              {d.map((t) => (
                <li key={t.id}>
                  <QuestionCard t={t} onAnswered={() => {
                    list.setData((prev) => (prev ?? []).filter((x) => x.id !== t.id));
                    setAnswered(`'${t.title}'에 답변을 남겼어요.`);
                  }} />
                </li>
              ))}
            </ul>
          )}
        </Async>
      </div>
    </>
  );
}

function QuestionCard({ t, onAnswered }: { t: Thread; onAnswered: () => void }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const left = timeLeft(t.createdAt);

  async function send() {
    if (body.trim().length < 10) { setError("질문자가 따라 할 수 있도록 10자 이상 써 주세요."); return; }
    setBusy(true); setError(undefined);
    try {
      await api.community.answer(t.id, body.trim());
      onAnswered();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
        <Badge>{BOARD[t.board] ?? t.board}</Badge>
        <span>{t.author.displayName}</span>
        <span>· {dateTimeLabel(t.createdAt)}</span>
        {left.text && <Badge tone={left.late ? "ink" : "saffron"}>{left.text}</Badge>}
        {t.answerCount > 0 && <span>· 답변 {t.answerCount}개</span>}
      </div>
      <h2 className="mt-2 text-[16px] font-bold">{t.title}</h2>
      <p className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed">{t.body}</p>
      {t.photoUrls.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {t.photoUrls.map((u) => (
            <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="질문 사진" className="size-24 rounded-[12px] bg-stone object-cover" /></a>
          ))}
        </div>
      )}
      {t.recipe && <p className="mt-2 text-[13px] text-muted">관련 레시피: <a className="font-semibold text-olive underline-offset-2 hover:underline" href={`${WEB_URL}/recipes/${t.recipe.slug || t.recipe.id}`} target="_blank" rel="noreferrer">{t.recipe.title} ↗</a></p>}

      {open ? (
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <label className="label" htmlFor={`a-${t.id}`}>내 답변</label>
          <textarea id={`a-${t.id}`} className="input min-h-32" maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)}
            placeholder="원인 → 지금 할 일 → 다음에 막는 법 순서로 쉬운 말로 써 주세요. 안전이 걱정되면(곰팡이·상한 냄새) 버리라고 알려 주세요." />
          {error && <Notice tone="neutral">{error}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="lg" onClick={() => setOpen(false)} disabled={busy}>닫기</Button>
            <Button variant="dark" size="lg" onClick={send} busy={busy}>답변 올리기</Button>
          </div>
          <p className="text-right text-[12px] text-muted">올린 답변은 커뮤니티에 공개돼요.</p>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" size="lg" onClick={() => setOpen(true)}>답변하기</Button>
          <a href={threadUrl(t.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center rounded-full border border-line bg-white px-4 text-[14px] font-semibold hover:bg-stone">
            웹에서 글 보기 ↗
          </a>
        </div>
      )}
    </Card>
  );
}
