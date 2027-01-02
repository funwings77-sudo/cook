"use client";

import { useEffect, useMemo, useState } from "react";
import type { IngredientGroup } from "@sotdam/shared";
import { intlLocale, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { ingredientGroupLabel } from "@/lib/labels";
import { Chip, PrimaryButton, inputCls } from "@/components/ui";
import { ErrorState } from "@/components/states";
import { Sheet } from "@/components/Sheet";
import { Glyph } from "@/components/Icons";

/**
 * 냉장고털기 '레시피 재료에서 고르기': 솥담 레시피에 많이 쓰인 재료를 분류별로 보여 주고 여러 개를 한 번에 고른다.
 * 이미 넣은 재료는 '있음'으로 보인다. 목록에 없으면 위 입력창에 직접 적는다.
 */
export function IngredientPickerSheet({ open, onClose, zoneName, seasoning, have, onAdd }: {
  open: boolean;
  onClose: () => void;
  zoneName: string;
  /** 양념 칸이면 양념 · 기름 · 향신료만, 아니면 그것과 물은 빼고 */
  seasoning: boolean;
  have: (name: string) => boolean;
  onAdd: (picked: { slug: string; name: string }[]) => void;
}) {
  const list = useAsync(() => api.ingredients.popular(200), [], open, "ingredients:popular");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<IngredientGroup | null>(null);
  const [picked, setPicked] = useState<{ slug: string; name: string }[]>([]);
  useEffect(() => { if (open) { setPicked([]); setQ(""); setGroup(null); } }, [open]);

  const SEASON_GROUPS: IngredientGroup[] = ["SEASONING", "OIL", "HERB_SPICE"];
  const base = (list.data ?? []).filter((i) => (seasoning ? SEASON_GROUPS.includes(i.group) : !SEASON_GROUPS.includes(i.group) && i.slug !== "water"));
  const groups = useMemo(() => {
    const seen: IngredientGroup[] = [];
    for (const i of base) if (!seen.includes(i.group)) seen.push(i.group);
    return seen;
  }, [base]);
  const shown = base.filter((i) => (!group || i.group === group) && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase())));
  const isPicked = (slug: string) => picked.some((p) => p.slug === slug);
  const toggle = (i: { slug: string; name: string }) => setPicked((ps) => (ps.some((p) => p.slug === i.slug) ? ps.filter((p) => p.slug !== i.slug) : [...ps, { slug: i.slug, name: i.name }]));

  return (
    <Sheet open={open} onClose={onClose} title={t("레시피 재료에서 고르기")}>
      <p className="-mt-2 mb-3 text-[14px] text-muted">{t("솥담 레시피에 많이 쓰인 순서예요. 숫자는 그 재료를 쓰는 레시피 수예요.")}</p>
      <label className="block">
        <span className="sr-only">{t("재료 이름으로 거르기")}</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("재료 이름으로 거르기")} autoComplete="off" className={inputCls} />
      </label>
      {groups.length > 1 && (
        <div className="no-scrollbar -mx-6 mt-2 flex gap-2 overflow-x-auto px-6" aria-label={t("재료 분류")}>
          <Chip selected={!group} onClick={() => setGroup(null)}>{t("전체")}</Chip>
          {groups.map((g) => <Chip key={g} selected={group === g} onClick={() => setGroup(group === g ? null : g)}>{ingredientGroupLabel[g] ?? g}</Chip>)}
        </div>
      )}
      <div className="mt-2 min-h-[120px]">
        {list.loading ? <p className="py-6 text-[15px] text-muted">{t("재료를 불러오는 중이에요…")}</p>
          : list.error ? <ErrorState compact error={list.error} onRetry={list.reload} />
          : shown.length === 0 ? <p className="py-6 text-[15px] text-muted">{t("목록에 없어요. 위 입력창에 직접 적어 주세요.")}</p>
          : (
            <div className="flex flex-wrap gap-x-2">
              {shown.map((i) => {
                const owned = have(i.name);
                return (
                  <Chip key={i.slug} selected={owned || isPicked(i.slug)} onClick={owned ? undefined : () => toggle(i)}>
                    {(owned || isPicked(i.slug)) && <Glyph e="✓" size={20} className="mr-1.5" />}
                    {i.name}
                    <span className="text-[13px] opacity-70">{owned ? t("있음") : i.count.toLocaleString(intlLocale())}</span>
                  </Chip>
                );
              })}
            </div>
          )}
      </div>
      <div className="sticky -bottom-10 -mx-6 mt-4 border-t border-sd-stroke bg-paper px-6 pb-2 pt-4">
        <PrimaryButton disabled={!picked.length} onClick={() => { onAdd(picked); onClose(); }} className="w-full">
          {picked.length ? t("{zone}에 {n}개 넣기", { zone: zoneName, n: picked.length }) : t("넣을 재료를 골라 주세요")}
        </PrimaryButton>
      </div>
    </Sheet>
  );
}
