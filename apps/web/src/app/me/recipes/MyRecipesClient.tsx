"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecipeCard } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { minutesText } from "@/lib/format";
import { PrimaryButton, Screen } from "@/components/ui";
import { ConfirmCard } from "@/components/Cards";
import { Cover } from "@/components/Cover";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { ActionError, PageHead, useAction, useToast } from "@/components/v3ui";

export function MyRecipesClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.myRecipes.list(), [user?.id], ready && !!user);
  const [list, setList] = useState<RecipeCard[] | null>(null);
  const [del, setDel] = useState<RecipeCard | null>(null);
  const act = useAction();
  const toast = useToast();
  useEffect(() => { if (q.data) setList(q.data); }, [q.data]);

  return (
    <Screen className="max-w-3xl">
      <PageHead title={t("내 레시피")} back="/me" soft={t("나만 보는")} strong={t("내 레시피")} sub={t("링크·글·사진에서 가져오거나 직접 쓴, 나만 보는 레시피예요.")} />
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what={t("레시피를 가져와 나만의 레시피로 둘 수 있어요")} next="/me/recipes" /></div> : (
        <>
          <div className="mt-5"><PrimaryButton href="/me/recipes/new">{t("레시피 가져오기")}</PrimaryButton></div>
          <p className="mt-2 text-[13px] text-muted">{t("가져온 레시피는 나만 볼 수 있어요. 공개하거나 판매할 수 없어요.")}</p>
          <ActionError className="mt-3" error={act.error} />
          <div className="mt-6">
            {q.loading && !list ? <Skeleton className="h-64" /> : q.error && !list ? <ErrorState error={q.error} onRetry={q.reload} />
              : !list?.length ? <EmptyState emoji="📝" title={t("아직 내 레시피가 없어요")} body={t("좋아하는 레시피 링크나 손글씨 사진을 가져와 봐요.")} />
              : (
                <ul className="divide-y divide-line rounded-[18px] glass">
                  {list.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 px-3 py-3">
                      <Link href={`/recipes/${r.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-[14px]"><Cover src={r.coverUrl} alt="" category={r.category} iconSize={22} /></span>
                        <span className="min-w-0">
                          <span className="block truncate font-serif font-bold">{r.title}</span>
                          <span className="flex items-center gap-2 text-[13px] text-muted"><span className="rounded-full bg-inverse px-2 text-[13px] font-bold leading-5 text-inverse-fg">{t("나만 보기")}</span>{r.minutes ? minutesText(r.minutes) : ""}</span>
                        </span>
                      </Link>
                      <Link href={`/me/recipes/${r.id}`} className="flex min-h-12 items-center px-2 text-[14px] font-bold">{t("고치기")}</Link>
                      <button type="button" onClick={() => setDel(r)} className="min-h-12 px-2 text-[14px] font-bold text-muted">{t("지우기")}</button>
                    </li>
                  ))}
                </ul>
              )}
          </div>
          <ConfirmCard open={!!del} title={t("이 레시피를 지울까요?")} confirmLabel={t("지우기")} accent={false} busy={act.busy}
            points={[t("‘{title}’이(가) 내 레시피에서 사라져요.", { title: del?.title ?? "" }), t("지운 레시피는 되살릴 수 없어요."), t("원문 사이트의 레시피는 그대로예요.")]}
            onCancel={() => setDel(null)}
            onConfirm={async () => {
              const d = del; if (!d) return;
              const ok = await act.run(async () => { await api.myRecipes.remove(d.id); return true; });
              setDel(null);
              if (ok) { setList((xs) => (xs ?? []).filter((x) => x.id !== d.id)); toast.show(t("지웠어요")); }
            }} />
        </>
      )}
      {toast.node}
    </Screen>
  );
}
