import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { ClassDetail } from "./ClassDetail";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("클래스") });
}

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClassDetail id={Number(id)} />;
}
