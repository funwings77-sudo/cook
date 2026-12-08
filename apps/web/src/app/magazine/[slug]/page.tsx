import type { Metadata } from "next";
import { tk } from "@sotdam/shared";
import { serverI18n } from "@/lib/serverLocale";
import { serverApi } from "@/lib/api";
import { IssueClient } from "./IssueClient";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { st } = await serverI18n();
  try {
    const m = await serverApi.magazine.get(slug);
    return { title: `${m.title} · ${st(tk("매거진"))}`, description: m.intro.slice(0, 120) };
  } catch {
    return { title: st(tk("매거진")) };
  }
}

export default async function IssuePage({ params }: Props) {
  const { slug } = await params;
  return <IssueClient slug={slug} />;
}
