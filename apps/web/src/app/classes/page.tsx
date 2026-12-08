import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ClassesClient } from "./ClassesClient";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("클래스"), description: tk("셰프와 장인에게 차근차근 배우는 요리·베이킹·발효 클래스.") });
}

export default function ClassesPage() {
  return <ClassesClient />;
}
