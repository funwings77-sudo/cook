import type { Metadata } from "next";
import { ShopClient } from "./ShopClient";

export const metadata: Metadata = { title: "마켓", description: "레시피에 쓰는 재료, 밀키트, 주방 도구를 한 번에." };

export default function ShopPage() {
  return <ShopClient />;
}
