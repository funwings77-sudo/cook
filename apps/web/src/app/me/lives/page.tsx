import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { MyLivesClient } from "./MyLivesClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("내 라이브") });
}

export default function MyLivesPage() {
  return <MyLivesClient />;
}
