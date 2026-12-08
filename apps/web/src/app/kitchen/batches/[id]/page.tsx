import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { BatchDetail } from "./BatchDetail";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("발효 기록"), robots: { index: false } });
}

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BatchDetail id={Number(id)} />;
}
