import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { PlayClient } from "./PlayClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("오늘의 한 솥"), description: tk("재료를 하나씩 보고 어떤 요리인지 맞혀요. 하루 한 문제, 로그인 없이 풀어요.") });
}

/** 기기마다 보통 · 쉬운 버전이 갈리므로 서버에서 미리 그리지 않는다 */
export default function PotPage() {
  return <PlayClient />;
}
