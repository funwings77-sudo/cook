import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { MyRecipesClient } from "./MyRecipesClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 레시피"), robots: { index: false } });
}

export default function MyRecipesPage() {
  return <MyRecipesClient />;
}
