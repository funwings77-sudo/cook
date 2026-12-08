import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { SeasonalClient } from "./SeasonalClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("제철"), description: tk("24절기와 이달의 제철 재료, 어울리는 레시피와 손질·보관 가이드를 모았어요.") });
}

export default function SeasonalPage() {
  return <SeasonalClient />;
}
