import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ShopClient } from "./ShopClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("마켓"), description: tk("레시피에 쓰는 재료, 밀키트, 주방 도구를 한 번에.") });
}

export default function ShopPage() {
  return <ShopClient />;
}
