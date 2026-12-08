import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { DrinkClient } from "./DrinkClient";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("음료 페어링") });
}

export default async function DrinkPage({ params }: Props) {
  const { slug } = await params;
  return <DrinkClient slug={decodeURIComponent(slug)} />;
}
