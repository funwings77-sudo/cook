import type { Metadata } from "next";
import { JobsClient } from "./JobsClient";

export const metadata: Metadata = { title: "채용", description: "주방·제과·제빵·양조 일자리를 찾고 수료 확인서와 함께 지원해요." };

export default function JobsPage() {
  return <JobsClient />;
}
