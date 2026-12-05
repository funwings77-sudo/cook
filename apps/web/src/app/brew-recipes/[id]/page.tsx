import type { Metadata } from "next";
import { BrewRecipeDetail } from "./BrewRecipeDetail";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "양조 레시피" };

export default async function BrewRecipePage({ params }: Props) {
  const { id } = await params;
  return <BrewRecipeDetail id={Number(id)} />;
}
