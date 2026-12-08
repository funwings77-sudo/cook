import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { BrewRecipeDetail } from "./BrewRecipeDetail";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("양조 레시피") });
}

export default async function BrewRecipePage({ params }: Props) {
  const { id } = await params;
  return <BrewRecipeDetail id={Number(id)} />;
}
