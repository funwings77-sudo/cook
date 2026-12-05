import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchClient } from "./SearchClient";

export const metadata: Metadata = { title: "찾기", description: "레시피 이름, 초성, 가진 재료, 나라, 시간으로 찾아요." };

export default function SearchPage() {
  return <Suspense><SearchClient /></Suspense>;
}
