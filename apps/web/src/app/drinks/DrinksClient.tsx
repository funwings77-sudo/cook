"use client";

import Link from "next/link";
import { useState } from "react";
import type { Drink } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { flavorLabel } from "@/lib/labels";
import { Chip, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { ChevronRight, Ic } from "@/components/Icons";
import { drinkIcon } from "./drinkIcon";

export function DrinkRow({ d, adult }: { d: Drink; adult: boolean }) {
  return (
    <Link href={`/drinks/${encodeURIComponent(d.slug)}`} className="sd-press flex min-h-[76px] items-center gap-[13px] rounded-[20px] border border-line py-2.5 pl-2.5 pr-3.5">
      <span aria-hidden className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-[17px] bg-stone [li:nth-child(odd)>a>&]:bg-sd-brand-weak"><Ic name={drinkIcon(d)} size={22} exact /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{d.name}
          {d.alcoholic && adult && d.abvRange && <span className="ml-2 text-[13px] font-medium text-muted">{t("도수 {abv}", { abv: d.abvRange })}</span>}
          {!d.alcoholic && <span className="ml-2 text-[13px] font-medium text-muted">{t("무알코올")}</span>}
        </span>
        <span className="line-clamp-2 text-[14px] leading-5 text-muted">{d.description}</span>
        {d.flavors.length > 0 && <span className="block text-[14px] leading-5 text-muted">{t("어울리는 맛:")} {d.flavors.map((f) => flavorLabel[f]).join(", ")}</span>}
      </span>
      <ChevronRight size={18} className="shrink-0 text-[#a19d94]" />
    </Link>
  );
}

export function DrinksClient() {
  const { user, ready } = useAuth();
  const adult = !!user?.adultVerified;
  const q = useAsync(() => api.drinks.list(), [user?.id], ready);
  const [kind, setKind] = useState<"ALL" | "SOFT" | "ALCOHOL">("ALL");
  // 서버가 미성년·비로그인에게는 무알코올만 주지만, 화면에서도 한 번 더 거른다.
  const visible = (q.data ?? []).filter((d) => !d.alcoholic || adult);
  const list = visible.filter((d) => kind === "ALL" || (kind === "SOFT" ? !d.alcoholic : d.alcoholic));
  return (
    <Screen>
      <PageHead title={t("음료 페어링")} soft={t("음식에 어울리는")} strong={t("음료를 골라요")} sub={t("음식 맛에 어울리는 음료를 골라 봐요. 직접 빚는 법도 있어요.")} />
      {adult && (
        <div className="mt-5 flex gap-2">
          <Chip selected={kind === "ALL"} onClick={() => setKind("ALL")}>{t("모두")}</Chip>
          <Chip selected={kind === "SOFT"} onClick={() => setKind("SOFT")}>{t("무알코올")}</Chip>
          <Chip selected={kind === "ALCOHOL"} onClick={() => setKind("ALCOHOL")}>{t("술")}</Chip>
        </div>
      )}
      <div className="mt-5">
        {!ready || q.loading ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
          : q.error ? <ErrorState error={q.error} onRetry={q.reload} />
          : !list.length ? <EmptyState emoji="🍵" title={t("보여 줄 음료가 없어요")} />
          : <ul className="grid gap-2">{list.map((d) => <li key={d.slug}><DrinkRow d={d} adult={adult} /></li>)}</ul>}
      </div>
      {!adult && <p className="mt-[22px] flex items-center gap-3 rounded-[18px] bg-stone px-4 py-3.5 text-[14px] leading-5 text-muted"><Ic name="shield" size={20} exact className="shrink-0" /><span className="flex-1">{t("술은 성인 확인을 한 사람에게만 보여요.")}</span> {user ? <Link href="/me#adult" className="flex min-h-11 items-center font-semibold text-fg">{t("성인 확인하기")}</Link> : <Link href="/login?next=/drinks" className="flex min-h-11 items-center font-semibold text-fg">{t("로그인하기")}</Link>}</p>}
    </Screen>
  );
}
