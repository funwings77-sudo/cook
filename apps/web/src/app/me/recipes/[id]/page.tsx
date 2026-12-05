import type { Metadata } from "next";
import { EditClient } from "./EditClient";

export const metadata: Metadata = { title: "내 레시피 고치기", robots: { index: false } };

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditClient id={Number(id)} />;
}
