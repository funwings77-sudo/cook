"use client";

import Link from "next/link";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { ChevronRight, Glyph } from "@/components/Icons";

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
      <h2 className="sd-text-section">{t("더 놀기")}</h2>
      <ul className="mt-3 space-y-2">
        {links.map((l) => <li key={l.href}><Link href={l.href} className="sd-press flex min-h-[72px] items-center gap-[13px] rounded-[20px] border border-line px-3 text-[16px] font-semibold tracking-[-0.4px]"><span aria-hidden className="icon-tile"><Glyph e={l.emoji} size={21} /></span><span className="flex-1">{l.label}</span><ChevronRight size={18} className="shrink-0 text-[#a19d94]" /></Link></li>)}
      </ul>
    </nav>
  );
}
