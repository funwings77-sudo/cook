import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { CollectionsClient } from "./CollectionsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("레시피 박스"), robots: { index: false } });
}

export default function CollectionsPage() {
  return <CollectionsClient />;
}
