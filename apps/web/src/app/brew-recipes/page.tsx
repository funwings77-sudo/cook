import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { BrewRecipesClient } from "./BrewRecipesClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("양조 레시피"), description: tk("다른 사람이 공유한 발효·양조 레시피를 찾아 내 배치로 복사해요.") });
}

export default function BrewRecipesPage() {
  return <BrewRecipesClient />;
}
