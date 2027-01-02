import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { serverApi } from "@/lib/api";
import { serverFirst } from "@/lib/serverFirst";
import { Suspense } from "react";
import { SearchClient } from "./SearchClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("찾기"), description: tk("레시피 이름, 초성, 가진 재료, 나라, 시간으로 찾아요.") });
}

export default async function SearchPage() {
  // 아무것도 고르지 않은 첫 화면에도 레시피가 보이게(처음 HTML에 요리 이름이 들어간다)
  const first = await serverFirst("search-first", async () => (await serverApi.recipes.list({ sort: "POPULAR", size: 6 })).items);
  return <Suspense><SearchClient initial={first} /></Suspense>;
}
