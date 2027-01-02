import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { api } from "@/lib/api";
import { serverFirst } from "@/lib/serverFirst";
import { ShelfClient } from "./ShelfClient";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("요리책 시간 여행"), description: tk("1779년부터 1930년까지 나온 옛 요리책의 레시피를 오늘의 양으로 풀어 줘요."), alternates: { canonical: "/time-travel" } });
}

export default async function Page() {
  return <ShelfClient initial={await serverFirst("old-books", () => api.oldBooks.shelf())} />;
}
