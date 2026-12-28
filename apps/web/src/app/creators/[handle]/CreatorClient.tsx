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
              <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-stone font-serif text-3xl font-bold">
                {p.creator.avatarUrl ? <Cover src={p.creator.avatarUrl} alt="" iconSize={24} /> : p.creator.displayName.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="font-serif text-[28px] font-bold leading-tight">{p.creator.displayName}{p.creator.verified && <span className="ml-1 text-[18px]" aria-label={t("검수된 크리에이터")}> ✓</span>}</h1>
                <p className="text-[14px] text-muted">@{p.creator.handle}{p.creator.kind === "BUSINESS" ? ` · ${t("사업자")}` : p.creator.kind === "SYSTEM" ? ` · ${t("공개 레시피")}` : ""}</p>
                <p className="mt-1 text-[14px] text-muted">{t("팔로워")} <b className="text-fg">{followers.toLocaleString(intlLocale())}</b> · {t("레시피")} <b className="text-fg">{p.recipeCount}</b>{p.guidesAnswered ? ` · ${t("전문가 답변 {n}", { n: p.guidesAnswered })}` : ""}</p>
              </div>
              {p.creator.kind !== "SYSTEM" && (
                <button type="button" onClick={toggle} disabled={act.busy} aria-pressed={following}
                  className={`min-h-12 rounded-[18px] px-6 font-bold disabled:opacity-60 ${following ? "border border-line" : "bg-sage text-on-sage"}`}>{following ? t("팔로잉") : t("팔로우")}</button>
              )}
            </header>
            {p.creator.kind === "SYSTEM" && (
              <p className="glass mt-4 rounded-[18px] px-4 py-3 text-[14px] text-muted">
                {t("식약처 공공데이터와 퍼블릭 도메인 레시피를 솥담이 정리해 올린 공개 레시피예요. 레시피마다 출처를 밝혀요.")} <Link href="/credits" className="font-semibold text-fg underline">{t("레시피 출처 보기")}</Link>
              </p>
            )}
            <ActionError className="mt-2" error={act.error} />
            {p.bio && <p className="mt-4 whitespace-pre-line text-[16px]">{p.bio}</p>}

            <SectionTitle>{t("레시피")}</SectionTitle>
            {!p.recipes.length ? <EmptyState emoji="🍳" title={t("아직 올린 레시피가 없어요")} /> : <FeedGrid items={p.recipes} />}

            {p.classes.length > 0 && (
              <>
                <SectionTitle>{t("클래스")}</SectionTitle>
                <ul className="grid gap-3">
                  {p.classes.map((c) => (
                    <li key={c.id}>
                      <Link href={`/classes/${c.id}`} className="flex gap-3 rounded-[18px] glass p-3">
                        <span className="h-20 w-28 shrink-0 overflow-hidden rounded-[14px]"><Cover src={c.coverUrl} alt="" iconSize={24} /></span>
                        <span className="min-w-0">
                          <span className="block font-serif font-bold leading-snug">{c.title}</span>
                          <span className="block text-[13px] text-muted">{t("{n}강", { n: c.lessons })} · {minutesText(c.minutes)} · {level(c.level)}</span>
                          <span className="block text-[14px] font-bold">{won(c.priceKrw)}{c.includedInMaster ? ` · ${t("마스터 포함")}` : ""}</span>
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
