import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { PassportClient } from "./PassportClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("세계 한 솥 여권"), robots: { index: false } });
}

export default function PassportPage() {
  return <PassportClient />;
}
