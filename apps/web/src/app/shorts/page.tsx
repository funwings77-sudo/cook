import type { Metadata } from "next";
import { ShortsClient } from "./ShortsClient";

export const metadata: Metadata = { title: "숏폼", description: "요리 단계 반복 영상과 만든 사람들의 짧은 인증 영상을 넘겨 봐요." };

export default function ShortsPage() {
  return <ShortsClient />;
}
