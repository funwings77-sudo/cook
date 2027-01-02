import Link from "next/link";
import { ingredientIcon, regionLabel, type GuideCard, type IconKey } from "@sotdam/shared";
import { Cover } from "@/components/Cover";
import { ChevronRight, Ic } from "@/components/Icons";
import { minutesText } from "@/lib/format";
import { guideTypeLabel } from "@/lib/labels";

const TYPE_ICON: Partial<Record<GuideCard["type"], IconKey>> = { TECHNIQUE: "knife", FERMENT_BASICS: "jar", FOLK_DRINK: "bottle", SAFETY: "shield" };
const WORDS: [RegExp, IconKey][] = [[/칼|썰기/, "knife"], [/불 조절|센 불/, "flame"], [/계량|저울/, "scale"], [/밥/, "rice"], [/온도/, "thermometer"], [/반죽|폴드/, "bread"], [/김치/, "cabbage"], [/소독/, "drops"], [/누룩/, "wheat"]];
/** 가이드 제목에 맞는 선 아이콘 */
const guideIcon = (g: GuideCard): IconKey => TYPE_ICON[g.type] === "shield" ? "shield" : WORDS.find(([r]) => r.test(g.title))?.[1] ?? TYPE_ICON[g.type] ?? ingredientIcon(g.title);

/** 가이드 한 줄(시안 S-guides): 사진이 있으면 사진, 없으면 아이콘 칸 */
export function GuideRow({ g }: { g: GuideCard }) {
  return (
    <Link href={`/guides/${encodeURIComponent(g.slug)}`} className="sd-press flex min-h-[76px] items-center gap-[13px] rounded-[20px] border border-line py-2.5 pl-2.5 pr-3.5">
      <span aria-hidden className="flex h-[54px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-[17px] bg-stone">
        {g.coverUrl ? <Cover src={g.coverUrl} alt="" iconSize={22} /> : <Ic name={guideIcon(g)} size={22} exact />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-[22px] tracking-[-0.4px]">{g.title}</span>
        <span className="block text-[14px] leading-5 text-muted">{guideTypeLabel[g.type]}{g.region ? `, ${regionLabel(g.region)}` : ""}, {minutesText(g.minutes)}</span>
        <span className="line-clamp-2 text-[14px] leading-5 text-muted">{g.summary}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-[#a19d94]" />
    </Link>
  );
}
