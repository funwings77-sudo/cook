import type { Metadata } from "next";
import { CollectionDetail } from "./CollectionDetail";

export const metadata: Metadata = { title: "레시피 박스", robots: { index: false } };

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CollectionDetail id={Number(id)} />;
}
