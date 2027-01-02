import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { RecordClient } from "./RecordClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 놀이 기록"), robots: { index: false } });
}

export default function Page() {
  return <RecordClient />;
}
