import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { GuidesClient } from "./GuidesClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("가이드"), description: tk("기법, 재료 손질, 발효 기초, 민속주 아카이브, 안전 수칙을 쉬운 말로 정리했어요.") });
}

export default function GuidesPage() {
  return <Suspense><GuidesClient /></Suspense>;
}
