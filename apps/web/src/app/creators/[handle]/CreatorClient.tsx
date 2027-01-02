"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { intlLocale, t, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { errorKind } from "@/lib/errors";
import { level, minutesText } from "@/lib/format";
import { Screen, SectionTitle } from "@/components/ui";
import { Cover } from "@/components/Cover";
import { FeedGrid } from "@/components/FeedGrid";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, useAction } from "@/components/v3ui";
import { TopBar } from "@/components/TopBar";
import { ShieldIcon } from "@/components/Icons";

export function CreatorClient({ handle }: { handle: string }) {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.creators.page(handle), [handle, user?.id], ready);
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const act = useAction();
  useEffect(() => { if (q.data) { setFollowing(q.data.following); setFollowers(q.data.followers); } }, [q.data]);
  const p = q.data;

  async function toggle() {
    if (!p) return;
    if (!user) { askLogin(); return; }
    const next = !following;
    if (user) { setFollowing(next); setFollowers((n) => n + (next ? 1 : -1)); }
    const ok = await act.run(async () => { if (next) await api.creators.follow(p.creator.id); else await api.creators.unfollow(p.creator.id); return true; });
    if (!ok && user) { setFollowing(!next); setFollowers((n) => n + (next ? -1 : 1)); }
  }

  return (
    <Screen>
      <TopBar title={t("크리에이터")} backHref="/search" />
      {!ready || q.loading ? <Skeleton className="mt-2 h-80" />
        : q.error ? (errorKind(q.error) === "notfound" ? <EmptyState emoji="👩‍🍳" title={t("크리에이터를 찾을 수 없어요")} /> : <ErrorState error={q.error} onRetry={q.reload} />)
        : p ? (
          <>
            <header className="flex flex-wrap items-center gap-4">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sd-brand-weak text-[28px] font-semibold">
                {p.creator.avatarUrl ? <Cover src={p.creator.avatarUrl} alt="" iconSize={24} /> : p.creator.displayName.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-[21px] font-semibold leading-[29px] tracking-[-0.7px]">{p.creator.displayName}{p.creator.verified && <span className="ml-1 text-[18px]" aria-label={t("검수된 크리에이터")}><ShieldIcon size={18} className="inline align-[-2px] text-[#80590a]" /></span>}</h1>
                <p className="text-[14px] text-muted">@{p.creator.handle}{p.creator.kind === "BUSINESS" ? `, ${t("사업자")}` : p.creator.kind === "SYSTEM" ? `, ${t("공개 레시피")}` : ""}</p>
                <p className="mt-1 text-[14px] text-muted">{t("팔로워")} <b className="font-semibold text-fg">{followers.toLocaleString(intlLocale())}</b>, {t("레시피")} <b className="font-semibold text-fg">{p.recipeCount}</b>{p.guidesAnswered ? `, ${t("전문가 답변 {n}", { n: p.guidesAnswered })}` : ""}</p>
              </div>
              {p.creator.kind !== "SYSTEM" && (
                <button type="button" onClick={toggle} disabled={act.busy} aria-pressed={following}
                  className={`h-11 rounded-[14px] px-5 text-[15px] font-semibold disabled:opacity-60 ${following ? "border border-line" : "bg-sage text-on-sage"}`}>{following ? t("팔로잉") : t("팔로우")}</button>
              )}
            </header>
            {p.creator.kind === "SYSTEM" && (
              <p className="glass mt-4 rounded-[20px] px-[18px] py-4 text-[14px] leading-5 text-muted">
                {t("식약처 공공데이터와 퍼블릭 도메인 레시피를 솥담이 정리해 올린 공개 레시피예요. 레시피마다 출처를 밝혀요.")} <Link href="/credits" className="font-semibold text-fg underline">{t("레시피 출처 보기")}</Link>
              </p>
            )}
            <ActionError className="mt-2" error={act.error} />
            {p.bio && <p className="mt-4 whitespace-pre-line text-[16px] leading-[25px]">{p.bio}</p>}

            <SectionTitle>{t("레시피")}</SectionTitle>
            {!p.recipes.length ? <EmptyState emoji="🍳" title={t("아직 올린 레시피가 없어요")} /> : <FeedGrid items={p.recipes} />}

            {p.classes.length > 0 && (
              <>
                <SectionTitle>{t("클래스")}</SectionTitle>
                <ul className="grid gap-2">
                  {p.classes.map((c) => (
                    <li key={c.id}>
                      <Link href={`/classes/${c.id}`} className="sd-press flex items-center gap-[13px] rounded-[20px] border border-line p-2.5">
                        <span className="h-20 w-28 shrink-0 overflow-hidden rounded-[14px]"><Cover src={c.coverUrl} alt="" iconSize={24} /></span>
                        <span className="min-w-0">
                          <span className="block text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{c.title}</span>
                          <span className="block text-[14px] leading-5 text-muted">{t("{n}강", { n: c.lessons })}, {minutesText(c.minutes)}, {level(c.level)}</span>
                          <span className="block text-[14px] font-semibold">{won(c.priceKrw)}{c.includedInMaster ? `, ${t("마스터 포함")}` : ""}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        ) : null}
    </Screen>
  );
}
