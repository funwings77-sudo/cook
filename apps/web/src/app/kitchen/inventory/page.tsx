import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { InventoryClient } from "./InventoryClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("재료 재고") });
}

export default function InventoryPage() {
  return <InventoryClient />;
}
