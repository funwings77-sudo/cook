import type { Metadata } from "next";
import { Suspense } from "react";
import { GuidesClient } from "./GuidesClient";

export const metadata: Metadata = { title: "가이드", description: "기법, 재료 손질, 발효 기초, 민속주 아카이브, 안전 수칙을 쉬운 말로 정리했어요." };

export default function GuidesPage() {
  return <Suspense><GuidesClient /></Suspense>;
}
