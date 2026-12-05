import type { Metadata } from "next";
import { serverApi } from "@/lib/api";
import { GuideClient } from "./GuideClient";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const g = await serverApi.guides.get(decodeURIComponent(slug));
    return { title: g.title, description: g.summary };
  } catch {
    return { title: "가이드" };
  }
}

export default async function GuidePage({ params }: Props) {
  const { slug } = await params;
  return <GuideClient slug={decodeURIComponent(slug)} />;
}
