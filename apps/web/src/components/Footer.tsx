"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isFocusMode } from "./Nav";
import { BUSINESS as B, t } from "@sotdam/shared";

export function Footer() {
  const path = usePathname();
  if (isFocusMode(path)) return null;
  return (
    <footer className="px-5 pb-28 text-[14px] leading-relaxed text-muted">
      <div className="glass space-y-2 rounded-[18px] p-4">
        <p className="font-serif text-[16px] font-bold text-fg">솥담</p>
        <ul className="space-y-1">
          <li>{t("영양 정보는 추정치예요. 건강 상태에 맞게 전문가와 상의해요.")}</li>
          <li><Link href="/safety" className="inline-flex min-h-11 items-center underline">{t("담금주 안전 수칙")}</Link> — {t("식약처가 알려 주는 원료만 써요. 집에서 증류하는 방법은 다루지 않아요.")}</li>
          <li>{t("판매 목적 주류 제조는 면허가 필요해요.")}</li>
          <li>{t("술 관련 내용은 성인 확인을 한 사람에게만 보여요.")}</li>
        </ul>
        <p className="pt-1">
          {B.company
            ? [B.company, B.owner && t("대표 {name}", { name: B.owner }), B.regNo && t("사업자등록번호 {n}", { n: B.regNo }), B.mailOrderNo && t("통신판매업 신고 {n}", { n: B.mailOrderNo }), B.address, B.contact && t("고객센터 {n}", { n: B.contact })].filter(Boolean).join(" · ")
            : t("사업자 정보와 고객센터를 준비하고 있어요.")}
        </p>
        <p className="flex flex-wrap gap-x-2">
          <Link href="/pricing" className="inline-flex min-h-11 items-center px-1.5">{t("요금제")}</Link>
          <Link href="/classes" className="inline-flex min-h-11 items-center px-1.5">{t("클래스")}</Link>
          <Link href="/lives" className="inline-flex min-h-11 items-center px-1.5">{t("라이브")}</Link>
          <Link href="/magazine" className="inline-flex min-h-11 items-center px-1.5">{t("매거진")}</Link>
          <Link href="/testers" className="inline-flex min-h-11 items-center px-1.5">{t("체험단")}</Link>
          <Link href="/experiences" className="inline-flex min-h-11 items-center px-1.5">{t("체험")}</Link>
          <Link href="/shop" className="inline-flex min-h-11 items-center px-1.5">{t("마켓")}</Link>
          <Link href="/shopping" className="inline-flex min-h-11 items-center px-1.5">{t("장보기")}</Link>
          <Link href="/guides" className="inline-flex min-h-11 items-center px-1.5">{t("가이드")}</Link>
          <Link href="/jobs" className="inline-flex min-h-11 items-center px-1.5">{t("채용")}</Link>
          <Link href="/credits" className="inline-flex min-h-11 items-center px-1.5">{t("사진·레시피 출처")}</Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center px-1.5">{t("이용약관")}</Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center px-1.5">{t("개인정보처리방침")}</Link>
        </p>
        <p>© {new Date().getFullYear()} SOTDAM</p>
      </div>
    </footer>
  );
}
