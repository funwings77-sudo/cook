import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { DrinksClient } from "./DrinksClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("음료 페어링"), description: tk("음식 맛에 어울리는 음료와 전통 음료") });
}

export default function DrinksPage() {
  return <DrinksClient />;
}
