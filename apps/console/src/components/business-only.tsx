"use client";
import { useStudio } from "@/lib/studio";
import { Empty, LinkButton } from "./ui";

export function BusinessOnly({ children }: { children: React.ReactNode }) {
  const { kind } = useStudio();
  if (kind !== "BUSINESS") {
    return (
      <Empty
        title="사업자 계정 전용 메뉴예요"
        desc="상품 판매·체험 예약·광고·판촉 쿠폰·협찬 공고·체험단·브랜드 분석·채용·팀 이용권·데이터 API는 사업자(양조장·쿠킹 스튜디오·판매자·광고주) 계정에서 쓸 수 있어요."
        action={<LinkButton href="/studio" variant="dark">대시보드로</LinkButton>}
      />
    );
  }
  return <>{children}</>;
}
