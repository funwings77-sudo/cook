import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { WeekClient } from "./WeekClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("이번 주 한 솥"), robots: { index: false } });
}

export default function Page() {
  return <WeekClient />;
}
