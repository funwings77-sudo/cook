import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { CookNowClient } from "./CookNowClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({
    title: tk("냉장고털기"),
    description: tk("우리 집 재료로 만들 수 있는 요리를 만들 수 있는 정도 순으로 보여 줘요."),
  });
}

export default function CookNowPage() {
  return <Suspense><CookNowClient /></Suspense>;
}
