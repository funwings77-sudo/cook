"use client";
import { RecipeEditor } from "@/components/recipe-editor";
import { LinkButton, PageHeader } from "@/components/ui";

export default function NewRecipePage() {
  return (
    <>
      <PageHeader title="새 레시피" desc="임시 저장해 두고 이어서 쓸 수 있어요. 검수 요청 전 안전 검사와 독창성 서약을 확인해요." actions={<LinkButton href="/studio/recipes">목록</LinkButton>} />
      <RecipeEditor />
    </>
  );
}
