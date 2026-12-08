import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { serverI18n } from "@/lib/serverLocale";
import { serverApi } from "@/lib/api";
import { IngredientClient } from "./IngredientClient";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { st } = await serverI18n();
  try {
    const i = await serverApi.ingredients.get(decodeURIComponent(slug));
    return { title: st(tk("{name} 손질·보관"), { name: i.name }), description: st(tk("{name} 손질법, 보관법, 제철, 대체 재료, 100g 영양 정보를 알려 줘요."), { name: i.name }) };
  } catch {
    return { title: st(tk("재료 사전")) };
  }
}

export default async function IngredientPage({ params }: Props) {
  const { slug } = await params;
  return <IngredientClient slug={decodeURIComponent(slug)} />;
}
