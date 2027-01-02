import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { PlayClient } from "../pot/PlayClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("지난 문제"), robots: { index: false } });
}

export default async function PastPuzzlePage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) notFound();
  return <PlayClient past={date} />;
}
