import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { TesterDetail } from "./TesterDetail";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("체험단 모집") });
}

export default async function TesterPage({ params }: Props) {
  const { id } = await params;
  return <TesterDetail id={Number(id)} />;
}
