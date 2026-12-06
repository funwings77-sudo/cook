"use client";

import { useRouter } from "next/navigation";
import type { RecipeDetail, RecipeDraft } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { Screen } from "@/components/ui";
import { ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { PageHead, useAction } from "@/components/v3ui";
import { RecipeEditor } from "../RecipeEditor";

const toDraft = (r: RecipeDetail): RecipeDraft => ({
  title: r.title, summary: r.summary, servings: r.servings, minutes: r.minutes, category: r.category, country: r.country, course: r.course,
  ingredients: r.ingredients.length ? r.ingredients : [{ name: "", household: "" }],
  steps: r.steps.length ? r.steps.map((s) => ({ order: s.order, text: s.text, timerSeconds: s.timerSeconds })) : [{ order: 1, text: "" }],
  coverUrl: r.coverUrl, sourceUrl: r.sourceUrl,
});

export function EditClient({ id }: { id: number }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const q = useAsync(() => api.recipes.get(id), [id, user?.id], ready && !!user && Number.isFinite(id));
  const save = useAction();
  async function onSave(d: RecipeDraft) {
    const r = await save.run(() => api.myRecipes.update(id, d));
    if (r) router.push(`/recipes/${r.slug}`);
  }
  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("고치기")} back="/me/recipes" soft={t("내 레시피를")} strong={t("고쳐 써요")} />
      <div className="mt-6">
        {!ready ? <Skeleton className="h-64" /> : !user ? <LoginPrompt what={t("내 레시피를 고칠 수 있어요")} next={`/me/recipes/${id}`} />
          : q.loading ? <Skeleton className="h-96" /> : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : q.data ? <RecipeEditor key={q.data.id} initial={toDraft(q.data)} onSave={onSave} busy={save.busy} error={save.error} /> : null}
      </div>
    </Screen>
  );
}
