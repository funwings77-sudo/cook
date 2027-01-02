"use client";

import Link from "next/link";
import { regionLabel, t, type RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { country, flag, level, minutesText } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { allergenLabel, cookingMethodLabel, courseLabel, langLabel } from "@/lib/labels";
import { Cover } from "@/components/Cover";
import { ErrorState, Skeleton } from "@/components/states";
import { OldMeasuresCard } from "@/components/OldMeasuresCard";

/** 지도에서 누른 레시피 하나: 사진 · 시간 · 재료 전부 · 만드는 순서 · 알레르기 · 출처까지 이 자리에서 본다 */
export function DishCard({ card: r, back, onClose }: { card: RecipeCard; back?: string; onClose: () => void }) {
  const q = useAsync(() => api.recipes.get(r.slug), [r.slug]);
  const d = q.data, lang = r.source?.textLanguage, n = d?.perServing;
  const facts = [minutesText(r.minutes), level(r.level), d && t("{n}인분", { n: d.servings }), r.course && courseLabel[r.course], r.cookingMethod && r.cookingMethod !== "OTHER" && cookingMethodLabel[r.cookingMethod],
    r.officialKcal ? t("공식 열량 {n} kcal", { n: Math.round(r.officialKcal) }) : n?.kcal ? t("1인분 약 {n} kcal", { n: Math.round(n.kcal) }) : null].filter(Boolean) as string[];
  const cc = r.source?.coverCredit;
  return (
    <article aria-label={r.title} className="border-b border-line bg-[#fdf3df] text-[#10262c]">
      <button type="button" onClick={onClose} className="flex min-h-12 items-center gap-1 px-4 text-[15px] font-bold">‹ {back ? t("{name}(으)로 돌아가기", { name: back }) : t("닫기")}</button>
      <div className="aspect-[4/3] w-full overflow-hidden"><Cover src={r.coverUrl} alt={r.title} category={r.category} dish={r} eager /></div>
      <div className="px-4 pb-5 pt-4">
        {cc && <p className="mb-2 text-[12px] text-[#486066]">{cc.match === "SIMILAR" && cc.dish ? t("비슷한 요리({dish})의 사진이에요", { dish: cc.dish }) : t("참고 사진")} · {[cc.author, cc.license].filter(Boolean).join(" · ")}</p>}
        <h2 lang={lang} className="text-[24px] font-extrabold leading-tight">{r.title}</h2>
        <p className="mt-1 text-[15px]"><span aria-hidden>{flag(r.country)}</span> {country(r.country)}{r.region ? ` · ${regionLabel(r.region)}` : ""}{r.rating > 0 ? ` · ★ ${r.rating.toFixed(1)}` : ""}</p>
        {lang && <p className="mt-2 rounded-[12px] bg-white px-3 py-2 text-[14px] font-semibold">{t("{lang} 원문이에요. 아직 번역하지 않았어요.", { lang: langLabel[lang] ?? lang })}</p>}
        {d?.summary && <p lang={lang} className="mt-2 text-[16px] leading-relaxed">{d.summary}</p>}
        <p className="mt-3 flex flex-wrap gap-1.5 text-[14px] font-semibold">{facts.map((x) => <span key={x} className="rounded-full bg-white px-3 py-1.5">{x}</span>)}</p>
        {d?.minutesEstimated && <p className="mt-1 text-[13px] text-[#486066]">{t("시간은 원본에 없어서 어림한 값이에요.")}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/recipes/${r.slug}`} className="inline-flex min-h-12 items-center rounded-full bg-[#f5b71e] px-5 text-[16px] font-extrabold text-[#402d00]">{t("레시피 열기")}</Link>
          <Link href={`/recipes/${r.slug}/cook`} className="inline-flex min-h-12 items-center rounded-full bg-[#10262c] px-5 text-[16px] font-bold text-white">{t("바로 요리하기")}</Link>
        </div>
        {q.error && !d ? <div className="mt-4"><ErrorState compact error={q.error} onRetry={q.reload} /></div> : !d ? <Skeleton className="mt-4 h-64" /> : (
          <>
            <h3 className="mb-1 mt-5 text-[17px] font-extrabold">{t("재료 {n}가지", { n: d.ingredients.length })}</h3>
            <ul lang={lang} className="divide-y divide-[#e6d9bd] rounded-[16px] bg-white px-4">
              {d.ingredients.map((i, k) => <li key={k} className="flex items-baseline justify-between gap-3 py-2.5 text-[16px]"><span>{i.name}{i.note && <small className="block text-[13px] text-[#486066]">{i.note}</small>}</span><b className="shrink-0 text-right">{i.household}</b></li>)}
            </ul>
            {d.allergens && d.allergens.length > 0 && <p className="mt-3 text-[15px]"><b>{t("알레르기")}</b> · {d.allergens.map((a) => allergenLabel[a]).join(", ")}</p>}
            <h3 className="mb-1 mt-5 text-[17px] font-extrabold">{t("만드는 순서")}</h3>
            <ol lang={lang} className="space-y-2">
              {d.steps.map((s) => <li key={s.order} className="flex gap-3 rounded-[16px] bg-white p-3 text-[16px] leading-relaxed"><b className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#10262c] text-[14px] text-white">{s.order}</b><span>{s.text}</span></li>)}
            </ol>
            {d.locked && <p className="mt-2 text-[14px] text-[#486066]">{t("나머지 단계는 레시피 화면에서 볼 수 있어요.")}</p>}
            <OldMeasuresCard recipeId={r.id} className="mt-4 !bg-white" />
            {r.source && <p className="mt-4 text-[13px] leading-relaxed text-[#486066]">{t("출처")}: <a href={r.source.url} target="_blank" rel="noreferrer noopener" className="underline">{r.source.attribution ?? r.source.name}</a> · {r.source.license}</p>}
          </>
        )}
      </div>
    </article>
  );
}
