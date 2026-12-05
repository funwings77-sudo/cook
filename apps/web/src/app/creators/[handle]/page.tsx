import type { Metadata } from "next";
import { serverApi } from "@/lib/api";
import { CreatorClient } from "./CreatorClient";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  try {
    const p = await serverApi.creators.page(decodeURIComponent(handle));
    return { title: `${p.creator.displayName}의 레시피`, description: p.bio || `${p.creator.displayName}님의 레시피와 클래스` };
  } catch {
    return { title: "크리에이터" };
  }
}

export default async function CreatorPage({ params }: Props) {
  const { handle } = await params;
  return <CreatorClient handle={decodeURIComponent(handle)} />;
}
