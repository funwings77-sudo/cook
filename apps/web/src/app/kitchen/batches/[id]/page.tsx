import type { Metadata } from "next";
import { BatchDetail } from "./BatchDetail";

export const metadata: Metadata = { title: "발효 기록", robots: { index: false } };

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BatchDetail id={Number(id)} />;
}
