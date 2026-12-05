import type { Metadata } from "next";
import { serverApi } from "@/lib/api";
import { JobClient } from "./JobClient";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const j = await serverApi.jobs.get(Number(id));
    return { title: `${j.title} · ${j.studio.name}`, description: j.description.slice(0, 120) };
  } catch {
    return { title: "채용 공고" };
  }
}

export default async function JobPage({ params }: Props) {
  const { id } = await params;
  return <JobClient id={Number(id)} />;
}
