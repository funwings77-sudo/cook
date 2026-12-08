import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { PricingClient } from "./PricingClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("요금제"), description: tk("무료로도 충분히 요리할 수 있어요. 더 많이 쓰고 싶을 때 구독해요.") });
}

export default function PricingPage() {
  return <PricingClient />;
}
