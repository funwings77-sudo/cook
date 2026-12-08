import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { PlanClient } from "./PlanClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("주간 식단"), robots: { index: false } });
}

export default function PlanPage() {
  return <PlanClient />;
}
