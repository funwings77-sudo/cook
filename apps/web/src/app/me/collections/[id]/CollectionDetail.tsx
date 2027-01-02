"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { RecipeCard, RecipeCollection } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Screen, SecondaryButton, inputCls } from "@/components/ui";
import { ConfirmCard } from "@/components/Cards";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { RecipeCardView } from "@/components/RecipeCard";
import { ActionError, useAction, useToast } from "@/components/v3ui";
import { TopBar } from "@/components/TopBar";
import { Glyph } from "@/components/Icons";

export function CollectionDetail({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const q = useAsync(() => api.collections.get(id), [id, user?.id], ready && !!user && Number.isFinite(id));
  const [box, setBox] = useState<RecipeCollection | null>(null);
  const [recipes, setRecipes] = useState<RecipeCard[]>([]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [del, setDel] = useState(false);
  const act = useAction();
  const toast = useToast();
  useEffect(() => { if (q.data) { setBox(q.data.collection); setRecipes(q.data.recipes); setName(q.data.collection.name); setEmoji(q.data.collection.emoji ?? ""); } }, [q.data]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const b = await act.run(() => api.collections.update(id, { name: name.trim() || box?.name, emoji: emoji.trim() || undefined }));
    if (b) { setBox(b); setEditing(false); }
  }
  async function removeRecipe(r: RecipeCard) {
    const b = await act.run(() => api.collections.removeRecipe(id, r.id));
    if (b) { setBox(b); setRecipes((xs) => xs.filter((x) => x.id !== r.id)); toast.show(t("‘{title}’을(를) 뺐어요", { title: r.title })); }
  }

  return (
    <Screen>
      <TopBar title={t("레시피 박스")} backHref="/me/collections" />
      {!ready ? <Skeleton className="mt-4 h-64" /> : !user ? <div className="mt-4"><LoginPrompt what={t("레시피 박스를 볼 수 있어요")} next={`/me/collections/${id}`} /></div>
        : q.loading && !box ? <Skeleton className="mt-4 h-64" /> : q.error && !box ? <div className="mt-4"><ErrorState error={q.error} onRetry={q.reload} /></div>
        : box ? (
          <>
            {editing ? (
              <form onSubmit={save} className="mt-3 flex gap-2">
                <label className="w-16"><span className="sr-only">{t("이모지")}</span><input className={`${inputCls} px-2 text-center`} value={emoji} maxLength={2} onChange={(e) => setEmoji(e.target.value)} /></label>
                <label className="flex-1"><span className="sr-only">{t("이름")}</span><input className={inputCls} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label>
                <SecondaryButton type="submit" disabled={act.busy} className="h-14">{t("저장")}</SecondaryButton>
              </form>
            ) : (
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <h1 className="pt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]"><span aria-hidden className="mr-1">{box.emoji || <Glyph e="📦" size={20} />}</span>{box.name}</h1>
                  <p className="text-muted">{t("{n}개 담겨 있어요", { n: box.count })}</p>
                </div>
                <div className="flex gap-1">
                  <button type="button" onClick={() => setEditing(true)} className="min-h-12 px-3 text-[14px] font-bold">{t("이름 바꾸기")}</button>
                  <button type="button" onClick={() => setDel(true)} className="min-h-12 px-3 text-[14px] font-bold text-muted">{t("지우기")}</button>
                </div>
              </div>
            )}
            <ActionError className="mt-3" error={act.error} />
            <div className="mt-6">
              {!recipes.length ? <EmptyState emoji="📦" title={t("박스가 비어 있어요")} body={t("레시피 화면에서 ‘레시피 박스에 담기’를 눌러 담아 봐요.")} action={<SecondaryButton href="/search">{t("레시피 찾기")}</SecondaryButton>} /> : (
                <ul className="grid grid-cols-2 gap-3">
                  {recipes.map((r) => (
                    <li key={r.id}>
                      <RecipeCardView r={r} />
                      <button type="button" onClick={() => removeRecipe(r)} disabled={act.busy} className="mt-1 min-h-12 text-[14px] font-semibold text-muted underline">{t("박스에서 빼기")}</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <ConfirmCard open={del} title={t("이 박스를 지울까요?")} confirmLabel={t("박스 지우기")} accent={false} busy={act.busy}
              points={[t("‘{name}’ 박스가 사라져요.", { name: box.name }), t("담긴 레시피 자체는 지워지지 않아요."), t("지운 박스는 되살릴 수 없어요.")]}
              onCancel={() => setDel(false)}
              onConfirm={async () => { const ok = await act.run(async () => { await api.collections.remove(id); return true; }); if (ok) router.push("/me/collections"); }} />
          </>
        ) : null}
      {toast.node}
    </Screen>
  );
}
