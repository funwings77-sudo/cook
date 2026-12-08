import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { serverI18n } from "@/lib/serverLocale";
import { serverApi } from "@/lib/api";
import { CreatorClient } from "./CreatorClient";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const { st } = await serverI18n();
  try {
    const p = await serverApi.creators.page(decodeURIComponent(handle));
    return { title: st(tk("{name}의 레시피"), { name: p.creator.displayName }), description: p.bio || st(tk("{name}님의 레시피와 클래스"), { name: p.creator.displayName }) };
  } catch {
    return { title: st(tk("크리에이터")) };
  }
}

export default async function CreatorPage({ params }: Props) {
  const { handle } = await params;
  return <CreatorClient handle={decodeURIComponent(handle)} />;
}
