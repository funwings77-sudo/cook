import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ToolsClient } from "./ToolsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("도구"), description: tk("베이커스 %, 반죽 물 온도, 발효 시간, 비중·도수, 소금물, 막걸리 배합, 계량 변환 계산기.") });
}

export default function ToolsPage() {
  return <ToolsClient />;
}
