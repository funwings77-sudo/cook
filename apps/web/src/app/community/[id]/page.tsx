import type { Metadata } from "next";
import { ThreadClient } from "./ThreadClient";

export const metadata: Metadata = { title: "커뮤니티 질문" };

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ThreadClient id={Number(id)} />;
}
