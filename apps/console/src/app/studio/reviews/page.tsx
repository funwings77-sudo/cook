"use client";
import { useState } from "react";
import type { PublicCook } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Notice, PageHeader, Pager } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { dateTimeLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type Review = PublicCook & { recipe: { id: number; title: string } };

export default function ReviewsPage() {
  const [page, setPage] = useState(0);
  const list = useLoad(() => api.studio.cookReviews(page), [page]);

  return (
    <>
      <PageHeader title="조리 인증·후기" desc="내 레시피로 요리한 사람들이 공개로 남긴 사진·영상·별점·한 줄 후기예요. 답글은 레시피 화면 후기 아래에 함께 보여요." />
      <Async state={list} rows={5} empty={(d) => (d.items.length === 0 ? <Empty title="아직 공개 후기가 없어요" desc="요리를 끝낸 사람이 '공개'로 남기면 여기에 모여요." /> : null)}>
        {(d) => (
          <>
            <ul className="grid gap-3 lg:grid-cols-2">
              {d.items.map((c) => (
                <li key={c.id}>
                  <ReviewCard c={c} onReplied={(r) => list.setData((prev) => prev ? { ...prev, items: prev.items.map((x) => (x.id === c.id ? { ...x, creatorReply: r.creatorReply } : x)) } : prev!)} />
                </li>
              ))}
            </ul>
            <Pager page={d.page} size={d.size} total={d.total} onPage={setPage} />
          </>
        )}
      </Async>
    </>
  );
}

function ReviewCard({ c, onReplied }: { c: Review; onReplied: (r: PublicCook) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(c.creatorReply?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function send() {
    if (!text.trim()) { setError("답글을 써 주세요."); return; }
    setBusy(true); setError(undefined);
    try {
      const r = await api.cooks.reply(c.id, text.trim());
      onReplied(r);
      setOpen(false);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Card className="h-full">
      <div className="flex gap-3">
        {c.videoUrl ? (
          <video src={c.videoUrl} controls preload="metadata" className="size-28 shrink-0 rounded-[12px] bg-stone object-cover" aria-label="후기 영상" />
        ) : c.photoUrl ? (
          <a href={c.photoUrl} target="_blank" rel="noreferrer" className="shrink-0"><img src={c.photoUrl} alt="후기 사진" className="size-28 rounded-[12px] bg-stone object-cover" /></a>
        ) : <span className="flex size-28 shrink-0 items-center justify-center rounded-[12px] bg-stone text-[12px] text-muted">사진 없음</span>}
        <div className="min-w-0 flex-1">
          <a className="block truncate text-[13px] font-semibold text-olive underline-offset-2 hover:underline" href={`${WEB_URL}/recipes/${c.recipe.id}`} target="_blank" rel="noreferrer">{c.recipe.title} ↗</a>
          <p className="mt-0.5 text-[12px] text-muted">{c.user.displayName} · {dateTimeLabel(c.createdAt)}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {c.rating != null && <Badge tone="saffron">별점 {c.rating}/5</Badge>}
            <span className="text-[12px] text-muted">좋아요 {c.likes}</span>
          </div>
          {c.comment && <p className="mt-2 whitespace-pre-wrap text-[14px]">{c.comment}</p>}
        </div>
      </div>
      {c.creatorReply && !open && (
        <div className="mt-3 rounded-[12px] bg-stone p-3 text-[13px]">
          <p className="font-semibold">내 답글 · <span className="font-normal text-muted">{dateTimeLabel(c.creatorReply.at)}</span></p>
          <p className="mt-0.5 whitespace-pre-wrap">{c.creatorReply.text}</p>
        </div>
      )}
      {open ? (
        <div className="mt-3 space-y-2">
          <textarea className="input min-h-20" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} aria-label="답글" placeholder="고마움과 다음에 해 볼 팁을 한두 문장으로." />
          {error && <Notice tone="neutral">{error}</Notice>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="lg" onClick={() => setOpen(false)} disabled={busy}>닫기</Button>
            <Button variant="dark" size="lg" onClick={send} busy={busy}>답글 올리기</Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex justify-end">
          <Button variant="outline" size="lg" onClick={() => setOpen(true)}>{c.creatorReply ? "답글 고치기" : "답글 달기"}</Button>
        </div>
      )}
    </Card>
  );
}
