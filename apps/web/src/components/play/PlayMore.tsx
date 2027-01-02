"use client";

import Link from "next/link";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";

/** 콘솔에서 켠 놀이만 보인다(지난 문제 · 이번 주 모임 · 뒤죽박죽 조리법). 모두 꺼져 있으면 아무것도 그리지 않는다 */
export function PlayMore() {
  const { data: x } = useAsync(() => api.puzzles.extras(), [], true, "play:extras");
  const links = [
    x?.past && { href: "/play/past", emoji: "📅", label: t("지난 문제") },
    x?.week && { href: "/play/week", emoji: "🥘", label: t("이번 주 한 솥") },
    x?.scramble && { href: "/play/scramble", emoji: "🔀", label: t("뒤죽박죽 조리법") },
  ].filter((l): l is { href: string; emoji: string; label: string } => !!l);
  if (!links.length) return null;
  return (
    <nav aria-label={t("더 놀기")} className="mt-7">
      <h2 className="text-[19px] font-extrabold">{t("더 놀기")}</h2>
      <ul className="mt-3 space-y-2">
        {links.map((l) => <li key={l.href}><Link href={l.href} className="sd-press flex min-h-14 items-center gap-3 rounded-[18px] bg-stone px-5 text-[17px] font-bold"><span aria-hidden>{l.emoji}</span>{l.label}</Link></li>)}
      </ul>
    </nav>
  );
}
