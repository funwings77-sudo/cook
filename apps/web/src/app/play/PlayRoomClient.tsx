"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { gameIcon, t } from "@sotdam/shared";
import { GAME_GROUPS, gameOf, gamesFor, gt, isWeekend, sendDone, todayGame } from "@sotdam/shared/games";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { guestKey } from "@/lib/play";
import { playStore, useGameLocale } from "@/lib/playRoom";
import { Ic } from "@/components/Icons";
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
  const g = today && (all.includes(today) ? today : all[0]);
  const any = () => router.push(`/play/g/${all[Math.floor(Math.random() * all.length)].code}`);

  if (l === false) return ( // 아직 놀이 글이 없는 언어: 오늘의 한 솥과 기존 놀이
    <Screen><PageHead title={t("놀이방")} /><PotCard /><PlayMore /></Screen>
  );
  return (
    <Screen>
      <PageHead title={t("놀이방")} strong={t("1분만 놀고 가세요")} sub={t("로그인 없이 누르기만 하면 돼요.")} />
      {g ? (
        <Link href={`/play/g/${g.code}`} className="sd-press mt-[22px] flex items-center gap-4 rounded-[24px] bg-sd-brand-weak p-5">
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] leading-5 text-muted">{t("오늘의 놀이")}</span>
            <span className="mt-[3px] block text-[21px] font-semibold leading-[29px] tracking-[-0.7px]">{gt(g.title)}{g.code === "cup" && d && isWeekend(d.date) ? `, ${t("주말 편")}` : ""}</span>
            <span className="block text-[15px] leading-[22px] text-muted">{gt(g.fun)}</span>
            <span className="mt-3.5 inline-flex h-11 items-center rounded-[14px] bg-sd-brand-solid px-[17px] text-[15px] font-semibold text-sd-fg-on-brand">{t("바로 하기")}</span>
          </span>
          <span aria-hidden className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-white"><Ic name={gameIcon(g.code)} size={44} exact /></span>
        </Link>
      ) : <Skeleton className="mt-5 h-[190px] rounded-[24px]" />}

      <nav aria-label={t("묶음 바로 가기")} className="-mx-5 mt-[22px] flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        <button type="button" onClick={any} disabled={!all.length} className="h-[42px] shrink-0 rounded-[14px] border border-sd-stroke-brand bg-sd-brand-solid px-4 text-[15px] font-semibold">{t("아무거나")}</button>
        {GAME_GROUPS.map((x) => <a key={x.code} href={`#${x.code}`} className="inline-flex h-[42px] shrink-0 items-center rounded-[14px] border border-line bg-stone px-4 text-[15px]">{l ? gt(x.title) : x.title}</a>)}
      </nav>

      <PotCard />
      {d && <div className="mt-[22px]"><Tray tray={d.tray} /><Link href="/play/record" className="mt-[22px] flex h-[54px] items-center justify-center gap-2 rounded-[17px] border border-line text-[16px] font-semibold"><Ic name="trophy" size={18} exact />{t("내 기록과 요리 도감")}</Link></div>}

      {GAME_GROUPS.map((x) => {
        const list = all.filter((y) => y.group === x.code);
        return list.length > 0 && (
          <section key={x.code} id={x.code} aria-labelledby={`h-${x.code}`} className="scroll-mt-20 pt-[22px]">
            <h2 id={`h-${x.code}`} className="sd-text-section">{gt(x.title)} <small className="ml-1 text-[14px] font-medium tracking-[-0.3px] text-muted">{gt(x.sub)}</small></h2>
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {list.map((y) => (
                <li key={y.code}>
                  <Link href={`/play/g/${y.code}`} className="sd-press flex h-full flex-col items-center gap-[9px] rounded-[20px] bg-stone px-1 pb-[15px] pt-[17px] text-center text-[14px] font-semibold leading-[19px] tracking-[-0.4px]">
                    <Ic name={gameIcon(y.code)} size={23} exact />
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
