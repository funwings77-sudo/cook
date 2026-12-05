"use client";
import { useRouter } from "next/navigation";
import { BusinessOnly } from "@/components/business-only";
import { JobForm } from "@/components/jobs";
import { LinkButton, PageHeader } from "@/components/ui";

export default function NewJobPage() {
  const router = useRouter();
  return (
    <BusinessOnly>
      <PageHeader title="공고 만들기" desc="먼저 '작성 중'으로 저장한 뒤, 다음 화면에서 게시해요." actions={<LinkButton href="/studio/jobs">목록</LinkButton>} />
      <div className="max-w-3xl">
        <JobForm onSaved={(j) => router.replace(`/studio/jobs/${j.id}`)} onCancel={() => router.push("/studio/jobs")} />
      </div>
    </BusinessOnly>
  );
}
