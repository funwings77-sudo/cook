import type { Metadata } from "next";
import { serverApi } from "@/lib/api";
import { LiveDetail } from "./LiveDetail";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const l = await serverApi.lives.get(Number(id));
    return { title: `${l.title} · 라이브`, description: l.summary.slice(0, 120) };
  } catch {
    return { title: "라이브 강좌" };
  }
}

export default async function LivePage({ params }: Props) {
  const { id } = await params;
  return <LiveDetail id={Number(id)} />;
}
