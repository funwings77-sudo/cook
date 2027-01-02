import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { serverApi } from "@/lib/api";
import { serverFirst } from "@/lib/serverFirst";
import { localeMeta } from "@/lib/serverLocale";
import { PlayClient } from "./PlayClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("오늘의 한 솥"), description: tk("재료를 하나씩 보고 어떤 요리인지 맞혀요. 하루 한 문제, 로그인 없이 풀어요.") });
}

export default async function PlayPage() {
  return <PlayClient initial={await serverFirst("puzzle", () => serverApi.puzzles.today())} />;
}
