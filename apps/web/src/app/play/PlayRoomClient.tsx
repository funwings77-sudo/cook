"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { t } from "@sotdam/shared";
import { GAME_GROUPS, gameOf, gamesFor, gt, isWeekend, sendDone, todayGame } from "@sotdam/shared/games";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";
import { playStore, useGameLocale } from "@/lib/playRoom";
import { GameArt } from "@/components/play/GameCanvas";
import { PlayMore } from "@/components/play/PlayMore";
import { PotCard } from "@/components/play/PotCard";
import { Tray } from "@/components/play/Tray";
import { PageHead } from "@/components/v3ui";
import { Screen } from "@/components/ui";
import { Skeleton } from "@/components/states";

/** 놀이방: 오늘의 놀이 → 묶음 바로 가기 · 아무거나 → 세 칸 메뉴. 첫 화면의 주요 선택은 셋까지 */
export function PlayRoomClient() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const l = useGameLocale();
  const q = useAsync(() => api.play.today(guestKey()), [user?.id], ready, `play:today:${user?.id ?? ""}`);
  const d = q.data;
  // 끊겨서 못 보낸 판이 있으면 지금 보낸다
  useEffect(() => { if (ready) void sendDone(playStore, api.play.finish); }, [ready]);

  const hidden = d?.hidden ?? [], all = l ? gamesFor(l).filter((g) => !hidden.includes(g.code)) : [];
  const today = l && d ? gameOf(todayGame(d.date, l, d.game)) : undefined;
  const g = today && (all.includes(today) ? today : all[0]), tint = GAME_GROUPS.find((x) => x.code === g?.group)?.tint;
  const any = () => router.push(`/play/g/${all[Math.floor(Math.random() * all.length)].code}`);

  if (l === false) return ( // 아직 놀이 글이 없는 언어: 오늘의 한 솥과 기존 놀이
    <Screen><PageHead title={t("놀이방")} /><PotCard /><PlayMore /></Screen>
  );
  return (
    <Screen>
      <PageHead title={t("놀이방")} strong={t("1분만 놀고 가세요")} sub={t("로그인 없이 누르기만 하면 돼요.")} />
      {g ? (
        <Link href={`/play/g/${g.code}`} className="sd-press mt-5 flex items-center gap-4 rounded-[24px] p-5 text-[#1f1810]" style={{ backgroundColor: tint }}>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">{t("오늘의 놀이")}</span>
            <span className="mt-1 block text-[24px] font-bold leading-tight">{gt(g.title)}{g.code === "cup" && d && isWeekend(d.date) ? ` · ${t("주말 편")}` : ""}</span>
            <span className="mt-1 block text-[16px]">{gt(g.fun)}</span>
            <span className="mt-3 inline-flex min-h-12 items-center rounded-full bg-sd-brand-solid px-6 text-[17px] font-bold text-sd-fg-on-brand">{t("바로 하기")}</span>
          </span>
          <GameArt n={g.art} className="w-24 shrink-0" />
        </Link>
      ) : <Skeleton className="mt-5 h-[190px] rounded-[24px]" />}

      <nav aria-label={t("묶음 바로 가기")} className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <button type="button" onClick={any} disabled={!all.length} className="min-h-12 shrink-0 rounded-full bg-[#1d1715] px-5 text-[16px] font-bold text-white">{t("아무거나")}</button>
        {GAME_GROUPS.map((x) => <a key={x.code} href={`#${x.code}`} className="inline-flex min-h-12 shrink-0 items-center rounded-full px-5 text-[16px] font-bold text-[#1f1810]" style={{ backgroundColor: x.tint }}>{l ? gt(x.title) : x.title}</a>)}
      </nav>

      <PotCard />
      {d && <div className="mt-5"><Tray tray={d.tray} /><Link href="/play/record" className="mt-2 flex min-h-12 items-center justify-center rounded-full border border-line text-[16px] font-bold">{t("내 기록과 요리 도감")}</Link></div>}

      {GAME_GROUPS.map((x) => {
        const list = all.filter((y) => y.group === x.code);
        return list.length > 0 && (
          <section key={x.code} id={x.code} aria-labelledby={`h-${x.code}`} className="scroll-mt-20 pt-7">
            <h2 id={`h-${x.code}`} className="text-[20px] font-bold">{gt(x.title)} <small className="text-[15px] font-normal text-muted">{gt(x.sub)}</small></h2>
            <ul className="mt-3 grid grid-cols-3 gap-2.5">
              {list.map((y) => (
                <li key={y.code}>
                  <Link href={`/play/g/${y.code}`} className="sd-press flex h-full min-h-[112px] flex-col items-center gap-2 rounded-[18px] border border-line bg-white px-1.5 pb-2.5 pt-3 text-center text-[15px] font-semibold leading-snug text-[#1f1810]">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px]" style={{ backgroundColor: x.tint }}><GameArt n={y.art} className="w-10" /></span>
                    <span className="[overflow-wrap:anywhere] [word-break:keep-all]">{gt(y.title)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <PlayMore />
    </Screen>
  );
}
