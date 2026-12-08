import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { TestersClient } from "./TestersClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("체험단"), description: tk("브랜드 상품을 먼저 써 보고 리뷰를 남겨요.") });
}

export default function TestersPage() {
  return <TestersClient />;
}
