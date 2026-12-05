import type { Metadata } from "next";
import { Suspense } from "react";
import { CookNowClient } from "./CookNowClient";

export const metadata: Metadata = {
  title: "지금 만들 수 있는 요리",
  description: "냉장고·냉동실·실온 재료와 양념을 적으면 지금 바로, 조금만 사면, 장보면 만들 수 있는 요리를 나눠 보여 줘요.",
};

export default function CookNowPage() {
  return <Suspense><CookNowClient /></Suspense>;
}
