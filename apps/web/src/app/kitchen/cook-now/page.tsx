import type { Metadata } from "next";
import { Suspense } from "react";
import { CookNowClient } from "./CookNowClient";

export const metadata: Metadata = {
  title: "냉장고털기",
  description: "우리 집 재료로 만들 수 있는 요리를 만들 수 있는 정도 순으로 보여 줘요.",
};

export default function CookNowPage() {
  return <Suspense><CookNowClient /></Suspense>;
}
