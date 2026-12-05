import type { Metadata } from "next";
import { RankingClient } from "./RankingClient";

export const metadata: Metadata = { title: "인기 순위", description: "이번 주·이번 달 많이 만든 레시피 순위와 순위 변화를 봐요." };

export default function RankingPage() {
  return <RankingClient />;
}
