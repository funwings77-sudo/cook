import type { Metadata } from "next";
import { LivesClient } from "./LivesClient";

export const metadata: Metadata = { title: "라이브 강좌", description: "크리에이터와 함께 실시간으로 만들어요. 끝난 라이브는 다시 볼 수 있어요." };

export default function LivesPage() {
  return <LivesClient />;
}
