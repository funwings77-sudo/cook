"use client";
import { useMemo } from "react";
import { RoleGuard, Shell, type NavGroup } from "@/components/shell";
import { hasAny, MASTER_ROLES, useAuth } from "@/lib/auth";

function MasterInner({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const isSuper = hasAny(user, ["SUPER_MASTER"]);
  const nav: NavGroup[] = useMemo(() => [
    { items: [{ href: "/master", label: "대시보드", exact: true }] },
    {
      title: "운영",
      items: [
        { href: "/master/users", label: "회원" },
        { href: "/master/moderation", label: "검수 큐" },
        { href: "/master/reports", label: "신고" },
        { href: "/master/campaigns", label: "광고 심사" },
        { href: "/master/products", label: "입점 심사" },
        { href: "/master/promotions", label: "판촉 심사" },
      ],
    },
    {
      title: "콘텐츠",
      items: [
        { href: "/master/guides", label: "가이드" },
        { href: "/master/ingredients", label: "재료 사전" },
        { href: "/master/public-recipes", label: "공개 레시피" },
        { href: "/master/puzzles", label: "오늘의 한 솥" },
        { href: "/master/play", label: "놀이방" },
        { href: "/master/step-images", label: "AI 단계 그림" },
        { href: "/master/step-videos", label: "AI 단계 영상" },
        { href: "/master/magazine", label: "매거진" },
        { href: "/master/lives", label: "라이브" },
      ],
    },
    {
      title: "사업(B2B)",
      items: [
        { href: "/master/b2b", label: "B2B 현황" },
        { href: "/master/jobs", label: "채용 공고" },
        { href: "/master/brands", label: "브랜드" },
        { href: "/master/sponsorships", label: "협찬" },
        { href: "/master/testers", label: "체험단" },
      ],
    },
    {
      title: "돈",
      items: [
        ...(isSuper ? [{ href: "/master/policy", label: "수익 정책" }] : []),
        { href: "/master/payments", label: "결제" },
        { href: "/master/settlements", label: "정산" },
        { href: "/master/ledger", label: "원장" },
      ],
    },
  ], [isSuper]);
  return <Shell area="슈퍼 마스터" nav={nav}>{children}</Shell>;
}

export default function MasterLayout({ children }: { children: React.ReactNode }) {
  return <RoleGuard allow={MASTER_ROLES}><MasterInner>{children}</MasterInner></RoleGuard>;
}
