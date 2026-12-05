import type { Metadata } from "next";
import { SeasonalClient } from "./SeasonalClient";

export const metadata: Metadata = { title: "제철", description: "24절기와 이달의 제철 재료, 어울리는 레시피와 손질·보관 가이드를 모았어요." };

export default function SeasonalPage() {
  return <SeasonalClient />;
}
