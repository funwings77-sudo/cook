"use client";
import { useParams } from "next/navigation";
import { MagazineEditor } from "@/components/magazine-editor";
import { Async, LinkButton, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";

export default function EditMagazinePage() {
  const { slug } = useParams<{ slug: string }>();
  const issue = useLoad(() => api.master.magazineIssue(decodeURIComponent(slug)), [slug]);
  return (
    <>
      <PageHeader title={issue.data?.title || "매거진 편집"} actions={<LinkButton href="/master/magazine" className="min-h-12">목록</LinkButton>} />
      <Async state={issue} rows={8}>{(d) => <MagazineEditor key={d.slug} initial={d} />}</Async>
    </>
  );
}
