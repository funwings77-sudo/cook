import type { Metadata } from "next";
import { TestersClient } from "./TestersClient";

export const metadata: Metadata = { title: "체험단", description: "브랜드 상품을 먼저 써 보고 리뷰를 남겨요." };

export default function TestersPage() {
  return <TestersClient />;
}
