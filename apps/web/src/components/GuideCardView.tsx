import Link from "next/link";
import type { GuideCard } from "@sotdam/shared";
import { regionLabel } from "@sotdam/shared";
import { guideTypeLabel } from "@/lib/labels";
import { minutesText } from "@/lib/format";
import { Cover } from "./Cover";

export function GuideCardView({ g }: { g: GuideCard }) {
  return (
    <Link href={`/guides/${encodeURIComponent(g.slug)}`} className="flex gap-4 rounded-[18px] glass p-3">
      <span className="h-20 w-20 shrink-0 overflow-hidden rounded-[14px]">
        <Cover src={g.coverUrl} alt="" category={g.type === "FOLK_DRINK" || g.type === "FERMENT_BASICS" ? "FERMENTATION" : "COOKING"} iconSize={24} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-muted">{guideTypeLabel[g.type]}{g.region ? ` · ${regionLabel(g.region)}` : ""} · {minutesText(g.minutes)}</span>
        <span className="block font-serif font-bold leading-snug">{g.title}</span>
        <span className="line-clamp-2 block text-[14px] text-muted">{g.summary}</span>
      </span>
    </Link>
  );
}
