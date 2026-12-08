import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { RankingClient } from "./RankingClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("인기 순위"), description: tk("이번 주·이번 달 많이 만든 레시피 순위와 순위 변화를 봐요.") });
}

export default function RankingPage() {
  return <RankingClient />;
}
