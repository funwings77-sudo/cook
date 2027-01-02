"use client";

import Link from "next/link";
import { cluesSeen, puzzleWord, t, type PuzzleState } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";

/** 홈 맨 위 '오늘의 한 솥' 카드: 첫 재료를 보여 주고 바로 풀러 간다. 낼 문제가 없으면 아무것도 그리지 않는다 */
export function PotCard({ initial }: { initial?: PuzzleState }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.puzzles.today(guestKey()), [user?.id], ready, `puzzle::${user?.id ?? ""}`, initial);
  const s = q.data;
  if (!s) return null;
  const end = s.state === "WON" || s.state === "LOST";
  return (
    <Link href="/play/pot" className="sd-press mt-[18px] flex items-center gap-3.5 rounded-[22px] bg-sd-brand-weak py-4 pl-[18px] pr-4">
      <span className="min-w-0 flex-1">
          <span className="block text-[14px] leading-5 text-muted">{t("오늘의 한 솥")}</span>
          <span className="block text-[18px] font-semibold leading-[26px] tracking-[-0.5px]">
            {s.state === "WON" ? (s.easy ? t("재료 {n}개 보고 맞혔어요", { n: cluesSeen(s) }) : t("맞혔어요! {n}점", { n: s.score })) : s.state === "LOST" ? t("오늘의 정답은 {name}", { name: s.answer?.name ?? "" }) : t("어떤 요리일까요?")}
          </span>
        {!end && <span className="mt-[9px] flex flex-wrap items-center gap-1.5">
        {s.clues.map((c) => <span key={c} className="flex h-[30px] items-center rounded-[10px] bg-white px-3 text-[14px] font-semibold">{puzzleWord(s, c)}</span>)}
        <span aria-hidden className="flex h-[30px] w-[30px] items-center justify-center rounded-[10px] border border-dashed border-[#b9a566] text-[14px]">?</span>
        </span>}
      </span>
        <span className="flex h-[46px] shrink-0 items-center rounded-[14px] bg-sd-brand-solid px-4 text-[15px] font-semibold">{end ? t("정답 보기") : s.state === "PLAYING" ? t("이어서 풀기") : t("맞혀 보기")}</span>
    </Link>
  );
}
