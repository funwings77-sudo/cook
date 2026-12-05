"use client";
import { useParams } from "next/navigation";
import { RecipeEditor } from "@/components/recipe-editor";
import { Async, LinkButton, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";

export default function EditRecipePage() {
  const { id } = useParams<{ id: string }>();
  const rid = Number(id);
  const recipe = useLoad(() => (Number.isFinite(rid) ? api.studio.recipe(rid) : Promise.reject(new Error("잘못된 레시피 번호예요."))), [rid]);
  return (
    <>
      <PageHeader title={recipe.data?.title || "레시피 편집"} actions={<LinkButton href="/studio/recipes">목록</LinkButton>} />
      <Async state={recipe} rows={8}>{(d) => <RecipeEditor key={d.id} initial={d} />}</Async>
    </>
  );
}
