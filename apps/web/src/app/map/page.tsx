import type { Metadata } from "next";
import { Suspense } from "react";
import { tk } from "@sotdam/shared";
import { localeMeta } from "@/lib/serverLocale";
import { api } from "@/lib/api";
import { serverFirst } from "@/lib/serverFirst";
import { MapClient } from "./MapClient";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("세계 레시피 지도"), description: tk("지도에서 나라를 누르면 그 나라 레시피와 자주 쓰는 재료, 걸리는 시간을 볼 수 있어요."), alternates: { canonical: "/map" } });
}

export default async function MapPage() {
  return <Suspense><MapClient initial={await serverFirst("world-map", () => api.worldMap.world())} /></Suspense>;
}
