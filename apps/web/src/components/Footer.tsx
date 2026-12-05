"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isFocusMode } from "./Nav";

export function Footer() {
  const path = usePathname();
  if (isFocusMode(path)) return null;
  return (
    <footer className="mt-8 border-t border-line pb-32 pt-8 text-[13px] text-muted md:pb-10">
      <div className="mx-auto max-w-5xl space-y-3 px-[18px]">
        <p className="font-serif text-lg font-bold text-fg">솥담</p>
        <ul className="space-y-1.5">
          <li>영양 정보는 추정치예요. 건강 상태에 맞게 전문가와 상의해요.</li>
          <li><Link href="/safety" className="underline">담금주 안전 수칙</Link> — 식약처가 알려 주는 원료만 써요. 집에서 증류하는 방법은 다루지 않아요.</li>
          <li>판매 목적 주류 제조는 면허가 필요해요.</li>
          <li>술 관련 내용은 성인 확인을 한 사람에게만 보여요.</li>
        </ul>
        <p className="pt-2">
          (주)솥담(가칭) · 대표 홍길동 · 사업자등록번호 000-00-00000 · 통신판매업 신고 제0000-서울-0000호 · 고객센터 help@example.com
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/pricing">요금제</Link>
          <Link href="/classes">클래스</Link>
          <Link href="/lives">라이브</Link>
          <Link href="/magazine">매거진</Link>
          <Link href="/testers">체험단</Link>
          <Link href="/experiences">체험</Link>
          <Link href="/shop">마켓</Link>
          <Link href="/shopping">장보기</Link>
          <Link href="/guides">가이드</Link>
          <Link href="/jobs">채용</Link>
          <Link href="/credits">사진 출처</Link>
          <span>이용약관</span>
          <span>개인정보처리방침</span>
        </p>
        <p>© {new Date().getFullYear()} SOTDAM</p>
      </div>
    </footer>
  );
}
