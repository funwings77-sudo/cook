import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ThreadClient } from "./ThreadClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("커뮤니티 질문") });
}

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ThreadClient id={Number(id)} />;
}
