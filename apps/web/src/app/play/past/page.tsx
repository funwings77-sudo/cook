import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { PastClient } from "./PastClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("지난 문제"), robots: { index: false } });
}

export default function Page() {
  return <PastClient />;
}
