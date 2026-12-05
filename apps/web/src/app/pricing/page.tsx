import type { Metadata } from "next";
import { PricingClient } from "./PricingClient";

export const metadata: Metadata = { title: "요금제", description: "무료로도 충분히 요리할 수 있어요. 더 많이 쓰고 싶을 때 구독해요." };

export default function PricingPage() {
  return <PricingClient />;
}
