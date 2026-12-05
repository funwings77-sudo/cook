import type { Metadata } from "next";
import { CookMode } from "./CookMode";

export const metadata: Metadata = { title: "요리 모드", robots: { index: false } };

export default async function CookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CookMode slug={decodeURIComponent(slug)} />;
}
