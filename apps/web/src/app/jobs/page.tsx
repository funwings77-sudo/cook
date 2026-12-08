import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { JobsClient } from "./JobsClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("채용"), description: tk("주방·제과·제빵·양조 일자리를 찾고 수료 확인서와 함께 지원해요.") });
}

export default function JobsPage() {
  return <JobsClient />;
}
