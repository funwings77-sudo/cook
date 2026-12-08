import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ShoppingClient } from "./ShoppingClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("장보기"), robots: { index: false } });
}

export default function ShoppingPage() {
  return <ShoppingClient />;
}
