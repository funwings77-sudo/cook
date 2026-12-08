import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ShortsClient } from "./ShortsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("숏폼"), description: tk("요리 단계 반복 영상과 만든 사람들의 짧은 인증 영상을 넘겨 봐요.") });
}

export default function ShortsPage() {
  return <ShortsClient />;
}
