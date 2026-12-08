import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { Suspense } from "react";
import { SearchClient } from "./SearchClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("찾기"), description: tk("레시피 이름, 초성, 가진 재료, 나라, 시간으로 찾아요.") });
}

export default function SearchPage() {
  return <Suspense><SearchClient /></Suspense>;
}
