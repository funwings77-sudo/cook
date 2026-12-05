"use client";
import { MagazineEditor } from "@/components/magazine-editor";
import { LinkButton, PageHeader } from "@/components/ui";

export default function NewMagazinePage() {
  return (
    <>
      <PageHeader title="새 매거진 호" desc="한 달에 한 호. 첫 섹션은 무료 회원도 보고, 나머지는 구독자만 봐요." actions={<LinkButton href="/master/magazine" className="min-h-12">목록</LinkButton>} />
      <MagazineEditor />
    </>
  );
}
