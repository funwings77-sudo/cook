import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { CookMode } from "./CookMode";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("요리 모드"), robots: { index: false } });
}

export default async function CookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CookMode slug={decodeURIComponent(slug)} />;
}
