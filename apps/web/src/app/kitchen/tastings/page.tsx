import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { TastingsClient } from "./TastingsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("시음 기록") });
}

export default function TastingsPage() {
  return <TastingsClient />;
}
