import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { ScrambleClient } from "./ScrambleClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("뒤죽박죽 조리법"), robots: { index: false } });
}

export default function Page() {
  return <ScrambleClient />;
}
