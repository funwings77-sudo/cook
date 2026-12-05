"use client";
import { useMemo } from "react";
import { RoleGuard, Shell, type NavGroup } from "@/components/shell";
import { api } from "@/lib/api";
import { hasAny, STUDIO_ROLES, useAuth } from "@/lib/auth";
import { StudioContext } from "@/lib/studio";
import { useLoad } from "@/lib/useLoad";

function StudioInner({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const settings = useLoad(() => api.studio.settings(), []);
  const kind = settings.data?.kind ?? (hasAny(user, ["BUSINESS"]) ? "BUSINESS" : "INDIVIDUAL");
  const isCreator = hasAny(user, ["CREATOR"]);

  const nav: NavGroup[] = useMemo(() => {
    const g: NavGroup[] = [
      {
        items: [
          { href: "/studio", label: "대시보드", exact: true },
          { href: "/studio/recipes", label: "레시피" },
          { href: "/studio/classes", label: "클래스" },
          { href: "/studio/lives", label: "라이브" },
        ],
      },
      {
        title: "학습",
        items: [{ href: "/studio/submissions", label: "과제 채점" }],
      },
      {
        title: "소통",
        items: [
          { href: "/studio/expert-questions", label: "전문가 상담" },
          { href: "/studio/reviews", label: "후기" },
        ],
      },
      {
        title: "수익",
        items: [
          { href: "/studio/earnings", label: "수익·정산" },
          { href: "/studio/simulator", label: "수익 시뮬레이터" },
          ...(isCreator ? [{ href: "/studio/sponsorships", label: "협찬" }] : []),
        ],
      },
    ];
    if (kind === "BUSINESS") {
      g.push({
        title: "사업",
        items: [
          { href: "/studio/products", label: "상품" },
          { href: "/studio/orders", label: "주문" },
          { href: "/studio/experiences", label: "체험" },
          { href: "/studio/bookings", label: "예약" },
          { href: "/studio/jobs", label: "채용" },
          { href: "/studio/team", label: "팀 이용권" },
          { href: "/studio/api", label: "데이터 API" },
        ],
      });
      g.push({
        title: "마케팅",
        items: [
          { href: "/studio/campaigns", label: "광고 캠페인" },
          { href: "/studio/promotions", label: "판촉 쿠폰" },
          { href: "/studio/briefs", label: "협찬 공고" },
          { href: "/studio/testers", label: "체험단" },
          { href: "/studio/insights", label: "브랜드 분석" },
        ],
      });
    }
    g.push({ items: [{ href: "/studio/settings", label: "설정" }] });
    return g;
  }, [kind, isCreator]);

  const ctx = useMemo(() => ({
    kind: kind as "INDIVIDUAL" | "BUSINESS",
    settings: settings.data,
    settingsError: settings.error,
    setSettings: settings.setData,
  }), [kind, settings.data, settings.error, settings.setData]);

  return (
    <StudioContext.Provider value={ctx}>
      <Shell area={kind === "BUSINESS" ? "사업자 스튜디오" : "크리에이터 스튜디오"} nav={nav}>{children}</Shell>
    </StudioContext.Provider>
  );
}

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allow={STUDIO_ROLES}>
      <StudioInner>{children}</StudioInner>
    </RoleGuard>
  );
}
