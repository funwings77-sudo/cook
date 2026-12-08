import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { tk } from "@sotdam/shared";
import { LessonPlayer } from "./LessonPlayer";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("강의 보기"), robots: { index: false } });
}

export default async function LessonPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const { id, lessonId } = await params;
  return <LessonPlayer classId={Number(id)} lessonId={Number(lessonId)} />;
}
