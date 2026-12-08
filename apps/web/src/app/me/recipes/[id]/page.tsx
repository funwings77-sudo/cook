import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { EditClient } from "./EditClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 레시피 고치기"), robots: { index: false } });
}

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditClient id={Number(id)} />;
}
