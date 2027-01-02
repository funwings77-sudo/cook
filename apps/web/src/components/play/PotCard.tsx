"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { puzzleWord, t, type PuzzleState, type PuzzleStreak } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { guestKey, localStreak } from "@/lib/play";
import { Pot } from "./Pot";

/** 홈 맨 위 '오늘의 한 솥' 카드: 첫 재료를 보여 주고 바로 풀러 간다. 낼 문제가 없으면 아무것도 그리지 않는다 */
export function PotCard({ initial }: { initial?: PuzzleState }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.puzzles.today(guestKey()), [user?.id], ready, `puzzle::${user?.id ?? ""}`, initial);
  const s = q.data;
  const [guest, setGuest] = useState<PuzzleStreak | null>(null);
  useEffect(() => { if (s && !s.streak) setGuest(localStreak(s.date)); }, [s]);
  if (!s) return null;
  const end = s.state === "WON" || s.state === "LOST";
  const streak = (s.streak ?? guest)?.current ?? 0;
  return (
    <Link href="/play" className="sd-press mt-4 block overflow-hidden rounded-[24px] bg-[#1d1715] p-5 text-white">
      <span className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold text-[#ffd23f]">{t("오늘의 한 솥")}{streak > 1 ? ` · ${t("{n}일째", { n: streak })}` : ""}</span>
          <span className="mt-1 block text-[21px] font-extrabold leading-snug tracking-[-0.02em]">
            {s.state === "WON" ? t("맞혔어요! {n}점", { n: s.score }) : s.state === "LOST" ? t("오늘의 정답은 {name}", { name: s.answer?.name ?? "" }) : t("어떤 요리일까요?")}
          </span>
        </span>
        <Pot className="h-16 w-auto shrink-0" />
      </span>
      <span className="mt-3 flex flex-wrap items-center gap-2">
        {!end && s.clues.map((c) => <span key={c} className="rounded-full bg-white px-3 py-1 text-[15px] font-bold text-[#1d1715]">{puzzleWord(s, c)}</span>)}
        {!end && <span aria-hidden className="rounded-full border border-dashed border-white/50 px-3 py-1 text-[15px] font-bold text-white/80">?</span>}
        <span className="ml-auto rounded-full bg-[#ffd23f] px-4 py-2 text-[15px] font-extrabold text-[#1d1715]">{end ? t("정답 보기") : s.state === "PLAYING" ? t("이어서 풀기") : t("맞혀 보기")}</span>
      </span>
    </Link>
  );
}
