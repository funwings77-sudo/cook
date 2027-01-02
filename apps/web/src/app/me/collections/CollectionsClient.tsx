"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecipeCollection } from "@sotdam/shared";
import { t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { Screen, SecondaryButton, inputCls } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, PageHead, useAction } from "@/components/v3ui";
import { Cover } from "@/components/Cover";
import { Glyph } from "@/components/Icons";

export const BOX_PLAN_REASON = tk("무료로는 레시피 박스를 3개까지 만들 수 있어요. 구독하면 마음껏 만들 수 있어요.");

export function CollectionsClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.collections.list(), [user?.id], ready && !!user);
  const [list, setList] = useState<RecipeCollection[] | null>(null);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const act = useAction();
  useEffect(() => { if (q.data) setList(q.data); }, [q.data]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const box = await act.run(() => api.collections.create({ name: n, emoji: emoji.trim() || undefined }));
    if (box) { setList((xs) => [...(xs ?? []), box]); setName(""); setEmoji(""); }
  }

  return (
    <Screen>
      <PageHead title={t("레시피 박스")} back="/me" soft={t("주제별로 나눠 담는")} strong={t("레시피 박스")} sub={t("주제별로 레시피를 나눠 담아 두세요.")} />
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what={t("레시피를 박스에 나눠 담을 수 있어요")} next="/me/collections" /></div> : (
        <>
          <form onSubmit={create} className="mt-5 flex gap-2">
            <label className="w-16"><span className="sr-only">{t("이모지")}</span><input className={`${inputCls} px-2 text-center`} value={emoji} maxLength={2} onChange={(e) => setEmoji(e.target.value)} placeholder="📦" /></label>
            <label className="flex-1"><span className="sr-only">{t("새 박스 이름")}</span><input className={inputCls} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t("새 박스 이름 (예: 아이 간식)")} /></label>
            <SecondaryButton type="submit" disabled={act.busy || !name.trim()} className="!h-[54px]">{t("만들기")}</SecondaryButton>
          </form>
          <ActionError className="mt-3" error={act.error} planReason={t(BOX_PLAN_REASON)} />
          <div className="mt-6">
            {q.loading && !list ? <Skeleton className="h-64" /> : q.error && !list ? <ErrorState error={q.error} onRetry={q.reload} />
              : !list?.length ? <EmptyState emoji="📦" title={t("아직 박스가 없어요")} body={t("레시피 화면에서 ‘레시피 박스에 담기’를 누르거나 위에서 만들어 봐요.")} />
              : (
                <ul className="grid grid-cols-2 gap-2">
                  {list.map((b) => (
                    <li key={b.id}>
                      <Link href={`/me/collections/${b.id}`} className="card block px-1.5 pb-3 pt-1.5">
                        <Mosaic urls={b.coverUrls} />
                        <p className="mt-2.5 px-1.5 text-[16px] font-semibold leading-[21px]"><span aria-hidden className="mr-1">{b.emoji || <Glyph e="📦" size={20} />}</span>{b.name}</p>
                        <p className="px-1.5 text-[14px] leading-[19px] text-muted">{t("{n}개", { n: b.count })}, {dateText(b.updatedAt)}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </>
      )}
    </Screen>
  );
}

export function Mosaic({ urls }: { urls: string[] }) {
  const four = [...urls.slice(0, 4)];
  if (!four.length) return <div className="aspect-square overflow-hidden rounded-[15px]"><Cover alt="" /></div>;
  return (
    <div className="grid aspect-square grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-[15px]">
      {Array.from({ length: 4 }).map((_, i) => <div key={i} className="overflow-hidden">{four[i] ? <Cover src={four[i]} alt="" iconSize={20} /> : <div className="h-full w-full bg-stone" />}</div>)}
    </div>
  );
}
