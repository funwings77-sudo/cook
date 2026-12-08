import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { AiChat } from "./AiChat";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("솥담 AI"), robots: { index: false } });
}

export default function AiPage() {
  return <AiChat />;
}
