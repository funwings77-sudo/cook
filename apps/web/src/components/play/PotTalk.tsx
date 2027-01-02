"use client";

import Link from "next/link";
import { useState } from "react";
import { t, type PuzzleTalk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";
import { ActionError, UserName, useAction } from "@/components/v3ui";

/** 문제 아래 한 줄 대화. 정답 이야기가 나오므로 끝까지 푼 사람에게만 보인다 */
export function PotTalk({ date }: { date: string }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.puzzles.talk(date, guestKey()), [date, user?.id], ready);
  const [now, setNow] = useState<PuzzleTalk | null>(null);
  const [text, setText] = useState("");
  const act = useAction();
  const d = now ?? q.data;
  if (!d) return null;
  async function say(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return askLogin();
    if (!text.trim() || act.busy) return;
    const n = await act.run(() => api.puzzles.say(date, text.trim()));
    if (n) { setNow(n); setText(""); }
  }
  return (
    <section aria-labelledby="pot-talk" className="mt-7">
      <h2 id="pot-talk" className="text-[19px] font-extrabold">{t("한 줄 이야기")}{d.count > 0 && <span className="ml-1.5 text-[15px] font-bold text-muted">{d.count}</span>}</h2>
      <form onSubmit={say} className="mt-3 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} aria-label={t("한 줄 이야기")} placeholder={t("이 요리, 먹어 봤나요?")} className="h-12 min-w-0 flex-1 rounded-full bg-stone px-5 text-[16px] outline-none focus-visible:ring-2" />
        <button type="submit" disabled={act.busy || (!!user && !text.trim())} className="min-h-12 shrink-0 rounded-full bg-sd-brand-solid px-5 text-[16px] font-bold text-sd-fg-on-brand disabled:opacity-50">{t("남기기")}</button>
      </form>
      <ActionError error={act.error} className="mt-2" />
      {d.items.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {d.items.map((a) => (
            <li key={a.id} className="rounded-[18px] bg-stone px-4 py-3">
              <span className="text-[14px] text-muted"><UserName u={a.author} /></span>
              <p className="mt-1 break-words text-[16px]">{a.body}</p>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-[15px] text-muted">{t("첫 한 줄을 남겨 주세요.")}</p>}
      {d.threadId && <Link href={`/community/${d.threadId}`} className="mt-1 inline-flex min-h-11 items-center text-[14px] text-muted underline">{t("커뮤니티에서 모두 보기")}</Link>}
    </section>
  );
}
