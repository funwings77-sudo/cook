import Link from "next/link";
import { t, type CookPhoto } from "@sotdam/shared";
import { flag } from "@/lib/format";

/** 완성 사진 모음. 새것부터 나란히 — 순위나 점수를 붙이지 않는다 */
export function CookPhotos({ items, showDish = true }: { items: CookPhoto[]; showDish?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-3">
      {items.map((x) => (
        <li key={x.cook.id}>
          <Link href={`/recipes/${x.recipeSlug}`} className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={x.cook.photoUrl} alt={t("{name} 완성 사진", { name: x.recipeTitle })} loading="lazy" className="aspect-square w-full rounded-[18px] bg-stone object-cover" />
            {showDish && <span className="mt-1.5 line-clamp-1 block text-[15px] font-bold"><span aria-hidden>{flag(x.country)}</span> {x.recipeTitle}</span>}
            {x.cook.comment && <span className="mt-0.5 line-clamp-2 block text-[14px]">{x.cook.comment}</span>}
            <span className="block text-[13px] text-muted">{x.cook.user.displayName}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
