import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { KitchenClient } from "./KitchenClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 주방"), robots: { index: false } });
}

export default function KitchenPage() {
  return <KitchenClient />;
}
