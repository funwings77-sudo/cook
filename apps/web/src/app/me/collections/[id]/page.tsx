import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { CollectionDetail } from "./CollectionDetail";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("레시피 박스"), robots: { index: false } });
}

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CollectionDetail id={Number(id)} />;
}
