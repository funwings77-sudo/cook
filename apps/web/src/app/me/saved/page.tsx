import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { SavedClient } from "./SavedClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("찜목록"), robots: { index: false } });
}

export default function SavedPage() {
  return <SavedClient />;
}
