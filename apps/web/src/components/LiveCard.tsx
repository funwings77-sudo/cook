"use client";

import Link from "next/link";
import type { LiveSession } from "@sotdam/shared";
import { won, t } from "@sotdam/shared";
import { dateTimeText, level, minutesText } from "@/lib/format";
import { liveAccessLabel, liveStatusLabel } from "@/lib/labels";
import { Cover } from "./Cover";
import { Countdown, StatusPill } from "./v4ui";

/** 라이브 가격 표시: 0원이면 무료, 마스터 포함이면 함께 적는다. */
export function livePriceText(l: LiveSession): string {
  if (l.priceKrw <= 0) return t("무료");
  return `${won(l.priceKrw)}${l.includedInMaster ? `, ${t("마스터 패스 무료")}` : ""}`;
}

/** 입장 버튼이 열리는 때: 시작 10분 전부터 끝날 때까지 */
export function joinWindow(l: LiveSession, now: number) {
  const start = new Date(l.startsAt).getTime();
  const opens = start - 10 * 60_000;
  const ends = start + l.minutes * 60_000;
  return { opens, ends, open: now >= opens && now < ends && (l.status === "SCHEDULED" || l.status === "LIVE") };
}

export function LiveCard({ l }: { l: LiveSession }) {
  const upcoming = l.status === "SCHEDULED";
  return (
    <Link href={`/lives/${l.id}`} className="card group flex gap-3.5 p-2.5">
      <div className="relative aspect-[4/3] w-32 shrink-0 overflow-hidden rounded-[15px]">
        <Cover src={l.coverUrl} alt={l.title} iconSize={28} />
        {l.status === "LIVE" && <span className="absolute left-2 top-2 rounded-[7px] bg-sd-brand-weak px-2 text-[13px] font-bold leading-5 text-[#80590a]">{t("방송 중")}</span>}
      </div>
      <div className="min-w-0 flex-1 py-1">
        <div className="flex flex-wrap gap-1.5">
          {l.status !== "SCHEDULED" && l.status !== "LIVE" && <StatusPill>{liveStatusLabel[l.status]}</StatusPill>}
          {l.rsvpByMe && <StatusPill tone="ok">{t("신청함")}</StatusPill>}
          {l.access !== "LOCKED" && l.priceKrw > 0 && <StatusPill>{liveAccessLabel[l.access]}</StatusPill>}
        </div>
        <h3 className="mt-1 line-clamp-2 text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{l.title}</h3>
        <p className="mt-0.5 text-[13px] text-muted">{l.creator.displayName}, {level(l.level)}, {minutesText(l.minutes)}</p>
        <p className="mt-0.5 text-[13px] text-muted">
          {dateTimeText(l.startsAt)}{upcoming && <>, <Countdown to={l.startsAt} /></>}
        </p>
        <p className="mt-1 text-[14px] font-bold">{livePriceText(l)}</p>
      </div>
    </Link>
  );
}
