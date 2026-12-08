import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { serverI18n } from "@/lib/serverLocale";
import { serverApi } from "@/lib/api";
import { LiveDetail } from "./LiveDetail";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { st } = await serverI18n();
  try {
    const l = await serverApi.lives.get(Number(id));
    return { title: `${l.title} · ${st(tk("라이브"))}`, description: l.summary.slice(0, 120) };
  } catch {
    return { title: st(tk("라이브 강좌")) };
  }
}

export default async function LivePage({ params }: Props) {
  const { id } = await params;
  return <LiveDetail id={Number(id)} />;
}
