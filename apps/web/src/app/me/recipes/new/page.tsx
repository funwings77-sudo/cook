import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ImportClient } from "./ImportClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("레시피 가져오기"), robots: { index: false } });
}

export default function NewRecipePage() {
  return <ImportClient />;
}
